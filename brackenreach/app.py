"""Local HTTP server and persistent campaign service for Brackenreach."""

import argparse
from contextlib import closing, contextmanager
from errno import EADDRINUSE
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
import re
import sqlite3
import sys
from threading import BoundedSemaphore
from uuid import uuid4
import webbrowser

from . import character, character_profile, coach, game, portrait_description, saves, story, story_memory, story_safety
from .learner import classify
from .narrator import Narrator


PACKAGE_ROOT = Path(__file__).resolve().parent
ROOT = PACKAGE_ROOT.parent
DEFAULT_DATABASE = ROOT / "data" / "campaigns.sqlite3"
PROJECT_FILE = PACKAGE_ROOT / "project.json"
STATIC_FILES = (
    "app.js", "styles.css", "menu.js", "menu.css", "menu-brand.png", "title.png", "brackenreach.png", "reedbank.png", "tollhouse.png",
    "coach.js", "coach.css", "character-builder.js", "character-builder.css", "encounter.js", "encounter.css",
    "portrait-stage.png", "portrait-paper.png", "portrait-renderer.js", "story-reveal.js", "story-reveal.css", "interface-motion.css",
    "character-mesh-head.js", "character-mesh-body.js", "character-mesh.js", "character-stage.js",
    "third-party-notices.txt",
    "story-setup.js", "story-setup.css",
)
STATIC = {"/": "index.html", **{f"/static/{name}": name for name in STATIC_FILES}}
CAMPAIGN_ROUTE = re.compile(r"/api/campaigns/([0-9a-f]{32})(/coach|/turns(?:/(\d{1,18})/feedback)?)?")
HISTORY_ROUTE = re.compile(r"/api/campaigns/([0-9a-f]{32})/history/([1-9][0-9]{0,17})")
RESTART_ROUTE = re.compile(r"/api/saves/([1-9][0-9]{0,9})/restart")
GITHUB_REPOSITORY = re.compile(r"https://github\.com/([A-Za-z0-9-]{1,39})/([A-Za-z0-9_.-]{1,100})/?")
MAX_BODY = 16_384
HTTP_WORKERS = 24
GAME_CLIENT_HEADER = "X-Brackenreach-Client"
GAME_CLIENT_VALUE = "local-game"
STORY_HISTORY_TURNS = 10
STORY_HISTORY_BYTES = 5000
JOURNAL_PAGE_TURNS = 40

SCHEMA = """
CREATE TABLE IF NOT EXISTS campaigns (
    id TEXT PRIMARY KEY,
    version INTEGER NOT NULL DEFAULT 0,
    state TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE IF NOT EXISTS turns (
    id INTEGER PRIMARY KEY,
    campaign_id TEXT NOT NULL REFERENCES campaigns(id),
    request_id TEXT,
    action TEXT,
    intent TEXT,
    confidence REAL,
    narration TEXT NOT NULL,
    roll TEXT,
    source TEXT NOT NULL DEFAULT 'local',
    UNIQUE(campaign_id, request_id)
);
CREATE INDEX IF NOT EXISTS turns_campaign_id ON turns(campaign_id, id);
CREATE TABLE IF NOT EXISTS feedback (
    turn_id INTEGER PRIMARY KEY REFERENCES turns(id),
    intent TEXT,
    note TEXT,
    rating TEXT,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE IF NOT EXISTS intent_confirmations (
    turn_id INTEGER PRIMARY KEY REFERENCES turns(id),
    intent TEXT NOT NULL,
    suggested_intent TEXT NOT NULL,
    confidence REAL NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
"""


class RequestError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def clean_text(value, label, maximum, *, required=True):
    if value is None and not required:
        return None
    if not isinstance(value, str):
        raise RequestError(400, f"{label} must be text.")
    cleaned = " ".join(value.split())
    if not cleaned and required:
        raise RequestError(400, f"Enter {label.lower()} first.")
    if len(cleaned) > maximum:
        raise RequestError(400, f"{label} can be at most {maximum} characters.")
    try:
        cleaned.encode("utf-8")
    except UnicodeEncodeError as error:
        raise RequestError(400, f"{label} contains unsupported characters.") from error
    return cleaned or None


def clean_story_text(value, label, maximum, *, allow_pause=False):
    if isinstance(value, str):
        value = story_safety.display_text(value)
    cleaned = clean_text(value, label, maximum)
    if not story_safety.is_sfw(cleaned):
        raise RequestError(400, "Keep the story non-explicit and try different wording.")
    if story_safety.requests_game_control(cleaned):
        raise RequestError(400, "Use this field for the story. Describe a scene or a character move.")
    if story_safety.is_opaque_signal(cleaned) and not (allow_pause and cleaned in {"...", "…"}):
        raise RequestError(400, f"Add a little context to the {label.lower()}.")
    return cleaned


def selected_mode(body):
    if "play_mode" not in body:
        return None  # Earlier clients still create and reopen their original campaign formats.
    value = body["play_mode"]
    if not isinstance(value, str) or value not in story.PLAY_MODES:
        raise RequestError(400, "Choose a play mode.")
    return value


def character_preview(body, *, mode="adventure"):
    name = clean_story_text(body.get("hero", "Rowan Vale"), "Hero name", 40)
    if play_mode := selected_mode(body):
        mode = "adventure" if play_mode == "tabletop" else "general"
    try:
        return character.build(name, body.get("character"), mode=mode)
    except ValueError as error:
        raise RequestError(400, str(error)) from error


def story_premise(body, play_mode=None):
    premise = body.get("premise")
    if play_mode in story.DEFAULT_PREMISES and (premise is None or (isinstance(premise, str) and not premise.strip())):
        return story.DEFAULT_PREMISES[play_mode]
    return clean_story_text(premise, "Story premise", 800)


def engine_for(state):
    return story if isinstance(state.get("story"), dict) else game


def visible_story_text(text, *, generated=False):
    if text is None:
        return None
    text = story_safety.display_text(text)
    if (not story_safety.is_sfw(text) or story_safety.requests_game_control(text)
            or (generated and not story_safety.is_safe_narration(text))):
        return "This entry is unavailable."
    return text


def saved_story_context(db, campaign_id, action=None):
    opening = db.execute("SELECT narration, source FROM turns WHERE campaign_id = ? AND action IS NULL ORDER BY id LIMIT 1",
                         (campaign_id,)).fetchone()
    history = []
    bytes_left = STORY_HISTORY_BYTES
    oldest_recent = None
    rows = db.execute("""SELECT id, action, narration, source FROM turns WHERE campaign_id = ? AND action IS NOT NULL
                         ORDER BY id DESC LIMIT ?""", (campaign_id, STORY_HISTORY_TURNS))
    for turn_id, saved_action, narration, source in rows:
        bytes_left -= len(saved_action.encode()) + len(narration.encode())
        if bytes_left < 0:
            break
        oldest_recent = turn_id
        history.append({"action": visible_story_text(saved_action),
                        "narration": visible_story_text(narration, generated=source == "model")})
    earlier = [
        {**entry, "action": visible_story_text(entry["action"]),
         "narration": visible_story_text(entry["narration"], generated=True)}
        for entry in story_memory.retrieve(db, campaign_id, action, oldest_recent)
    ]
    start = visible_story_text(opening[0], generated=opening[1] == "model") if opening else None
    return start, history[::-1], earlier


def journal_page(db, campaign_id, before=None):
    cutoff = "AND turns.id < ?" if before is not None else ""
    parameters = (campaign_id, before) if cutoff else (campaign_id,)
    rows = db.execute(f"""SELECT turns.*, feedback.intent AS corrected_intent, feedback.note, feedback.rating,
                          intent_confirmations.intent AS confirmed_intent
                          FROM turns LEFT JOIN feedback ON feedback.turn_id = turns.id
                          LEFT JOIN intent_confirmations ON intent_confirmations.turn_id = turns.id
                          WHERE campaign_id = ? {cutoff} ORDER BY turns.id DESC LIMIT ?""",
                      (*parameters, JOURNAL_PAGE_TURNS + 1)).fetchall()
    page = rows[:JOURNAL_PAGE_TURNS]
    turns = []
    for row in reversed(page):
        feedback = {key: row[column] for key, column in
                    (("intent", "corrected_intent"), ("note", "note"), ("rating", "rating"))
                    if row[column] is not None}
        turns.append({
            "id": row["id"], "action": visible_story_text(row["action"]), "intent": row["intent"],
            "confidence": row["confidence"],
            "narration": visible_story_text(row["narration"], generated=row["source"] == "model"),
            "roll": json.loads(row["roll"]) if row["roll"] else None,
            "source": row["source"], "feedback": feedback or None, "confirmed_intent": row["confirmed_intent"],
        })
    return {"turns": turns, "before_turn_id": page[-1]["id"] if len(rows) > JOURNAL_PAGE_TURNS else None}


def load_project(path=PROJECT_FILE):
    try:
        configured = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError, RecursionError):
        configured = {}
    if not isinstance(configured, dict):
        configured = {}

    def label(key, default):
        try:
            return clean_text(configured.get(key), key, 80, required=False) or default
        except RequestError:
            return default

    title = label("title", "Brackenreach")
    studio = label("studio", "Fenlatch Games")
    year = configured.get("copyright_year")
    if type(year) is not int or not 1000 <= year <= 9999:
        year = 2026
    link = configured.get("github_url")
    match = GITHUB_REPOSITORY.fullmatch(link.strip()) if isinstance(link, str) else None
    github = None
    if match:
        owner, repository = match.groups()
        repository = repository.removesuffix(".git")
        if repository and repository not in {".", ".."}:
            github = f"https://github.com/{owner}/{repository}"
    return {"title": title, "studio": studio, "copyright": f"© {year} {studio}", "github_url": github}


def clarification(campaign_id, version, action, predicted):
    likely = [key for key in (predicted["intent"], predicted["alternate"])
              if key in game.INTENTS and key != "other"]
    choices = dict.fromkeys([*likely, *game.INTENTS])
    return {
        "id": campaign_id, "version": version,
        "clarification": {"action": action, "confidence": predicted["confidence"],
                          "choices": [{"id": key, "label": game.INTENTS[key]} for key in choices]},
    }


class Campaigns:
    def __init__(self, path, narrator):
        self.path = Path(path)
        self.narrator = narrator
        self.project = load_project()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as db:
            db.execute("PRAGMA journal_mode = WAL")
            db.executescript(SCHEMA + saves.SAVES_SCHEMA + story_memory.SCHEMA)
            db.execute("BEGIN IMMEDIATE")
            saves.migrate(db)
            for campaign_id, state in db.execute("SELECT id, state FROM campaigns"):
                if engine_for(json.loads(state)) is story:
                    story_memory.backfill(db, campaign_id)

    @contextmanager
    def connect(self):
        with closing(sqlite3.connect(self.path)) as db, db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys = ON")
            yield db

    def find(self, db, campaign_id):
        record = db.execute(
            """SELECT campaigns.*, campaign_slots.slot FROM campaigns JOIN campaign_slots
               ON campaign_slots.campaign_id = campaigns.id AND campaign_slots.active = 1
               WHERE campaigns.id = ?""", (campaign_id,),
        ).fetchone()
        if record is None:
            raise RequestError(404, "Campaign not found.")
        return record

    def list(self):
        with self.connect() as db:
            db.execute("BEGIN")
            rows = saves.active_slots(db)
            slot_count = saves.display_count(db)
            campaigns = []
            for row in rows:
                state = json.loads(row["state"])
                view = engine_for(state).describe(state)
                campaigns.append({
                    "id": row["id"], "hero": visible_story_text(view["hero"]["name"]), "location": view["location"],
                    "status": view["status"], "updated_at": row["updated_at"], "slot": row["slot"],
                    "version": row["version"], "chapter": view["chapter"],
                    **({"play_mode": view["play_mode"]} if view.get("play_mode") else {}),
                })
        return {"campaigns": campaigns, "intents": game.INTENTS, "ai": self.narrator.status(),
                "slot_count": slot_count, "project": self.project}

    def preview_story(self, body):
        play_mode = selected_mode(body)
        premise = story_premise(body, play_mode)
        options = character.catalog()
        advice = None if premise == story.DEFAULT_PREMISES.get(play_mode) else self.narrator.suggest_character(premise, options)
        return {**story.plan(premise, open_story=True, play_mode=play_mode), "premise": premise,
                "character_setup": character_profile.setup(premise, options, advice, play_mode=play_mode)}

    def preview_appearance(self, body):
        description = clean_story_text(body.get("description"), "Appearance description", portrait_description.DESCRIPTION_LIMIT)
        if not story_safety.is_safe_narration(description):
            raise RequestError(400, "Describe the portrait in plain text.")
        assist = body.get("assist", False)
        if type(assist) is not bool:
            raise RequestError(400, "Choose whether to use the storyteller for this portrait.")
        catalog = character.APPEARANCE
        preview = portrait_description.interpret(description, catalog)
        if assist and preview["unresolved"]:
            remaining = {field: options for field, options in catalog.items() if field not in preview["appearance"]
                         and field not in character.FACE_CONTROLS}
            advice = self.narrator.suggest_appearance(preview["unresolved"], remaining)
            if advice:
                return portrait_description.interpret(description, catalog, advice)
        return preview

    def create(self, body):
        play_mode = selected_mode(body)
        premise = story_premise(body, play_mode) if play_mode or body.get("premise") is not None else None
        mode = body.get("character_mode", "general") if premise else "adventure"
        if mode not in ("general", "adventure"):
            raise RequestError(400, "Choose a valid character editor.")
        focus = body.get("character_focus") if premise else None
        if focus is not None and (not isinstance(focus, str) or focus not in character_profile.FOCUSES):
            raise RequestError(400, "Choose a valid character setup focus.")
        if play_mode == "tabletop":
            focus = "tabletop"
        elif play_mode == "life_paths":
            focus = "family"
        elif play_mode == "free_roam" and focus in (None, "tabletop"):
            focus = "character"
        hero = character_preview(body, mode=mode)
        campaign_id = uuid4().hex
        if premise:
            state = story.new_story(hero, premise, open_story=True, character_focus=focus, play_mode=play_mode)
            opening = story.opening(state)
            if play_mode == "life_paths":
                source = "local"
            else:
                opening, source = self.narrator.improvise(story.describe(state), None, opening)
        else:
            state = game.new_game(hero["name"], hero)
            opening, source = game.opening(state), "local"
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            slot = saves.reserve(db, body.get("slot"))
            db.execute("INSERT INTO campaigns(id, state) VALUES (?, ?)", (campaign_id, json.dumps(state)))
            db.execute("INSERT INTO turns(campaign_id, narration, source) VALUES (?, ?, ?)", (campaign_id, opening, source))
            saves.link(db, campaign_id, slot, hero)
        return self.get(campaign_id)

    def restart(self, slot, body):
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            campaign_id = saves.restart(db, slot, body.get("campaign_id"), body.get("version"))
        return self.get(campaign_id)

    def get(self, campaign_id):
        with self.connect() as db:
            db.execute("BEGIN")
            record = self.find(db, campaign_id)
            journal = journal_page(db, campaign_id)
            counts = db.execute("""SELECT (SELECT count(*) FROM (
                       SELECT turn_id FROM feedback WHERE intent IS NOT NULL
                       UNION SELECT turn_id FROM intent_confirmations)),
                       (SELECT count(note) FROM feedback)""").fetchone()
        state = json.loads(record["state"])
        view = engine_for(state).describe(state)
        view["hero"] = {**view["hero"], "name": visible_story_text(view["hero"]["name"])}
        if view.get("story"):
            premise = visible_story_text(view["story"]["premise"])
            view["story"] = {**view["story"], "premise": premise}
            if view.get("play_mode"):
                view["objective"] = visible_story_text(view["objective"])
            elif view["story"].get("style") == "open":
                view["objective"] = premise
        turns = journal["turns"]
        return {
            **view, **journal, "id": campaign_id, "version": record["version"], "slot": record["slot"],
            "learning": {"corrections": counts[0], "notes": counts[1]},
            "ai": self.narrator.status(), "coach": coach.guide(view, turns[-1] if len(turns) > 1 else None),
        }

    def history(self, campaign_id, before):
        with self.connect() as db:
            db.execute("BEGIN")
            self.find(db, campaign_id)
            return journal_page(db, campaign_id, before)

    def coach_answer(self, campaign_id, body):
        question = clean_text(body.get("question"), "Question", 240)
        with self.connect() as db:
            record = self.find(db, campaign_id)
        state = json.loads(record["state"])
        return coach.answer(engine_for(state).describe(state), question)

    def turn(self, campaign_id, body):
        action = clean_story_text(body.get("action"), "Action", 500, allow_pause=True)
        request_id = clean_text(body.get("request_id"), "Request ID", 80)
        version = body.get("version")
        if type(version) is not int or version < 0:
            raise RequestError(400, "A valid campaign version is required.")
        explicit_intent = clean_text(body.get("intent"), "Intent", 32, required=False)
        if "intent" in body and explicit_intent not in game.INTENTS:
            raise RequestError(400, "Choose a valid game action.")

        with self.connect() as db:
            db.execute("BEGIN")
            record = self.find(db, campaign_id)
            already_saved = self.check_turn(db, campaign_id, request_id, action)
            if not already_saved:
                self.check_version(record, version)
                state = json.loads(record["state"])
                engine = engine_for(state)
                if engine.describe(state)["status"] != "active":
                    raise RequestError(409, "This adventure has ended. Start a new campaign to play again.")
                direct_intent = story.action_intent(state, action) if engine is story else game.tactic_intent(state, action)
                corrections = [] if direct_intent else db.execute(
                    """SELECT turns.action, coalesce(feedback.intent, intent_confirmations.intent) AS intent
                       FROM turns LEFT JOIN feedback ON feedback.turn_id = turns.id
                       LEFT JOIN intent_confirmations ON intent_confirmations.turn_id = turns.id
                       WHERE feedback.intent IS NOT NULL OR intent_confirmations.intent IS NOT NULL
                       ORDER BY CASE WHEN feedback.intent IS NOT NULL THEN feedback.updated_at
                                ELSE intent_confirmations.created_at END, turns.id""",
                ).fetchall()
                opening, recent, earlier = None, [], []
                if engine is story and self.narrator.enabled:
                    opening, recent, earlier = saved_story_context(db, campaign_id, action)
        if already_saved:
            return self.get(campaign_id)

        confirmed = None
        if direct_intent:
            intent, confidence = direct_intent, 1.0
        else:
            predicted = classify(action, [(row["action"], row["intent"]) for row in corrections])
            if engine is game and explicit_intent is None and predicted["needs_clarification"]:
                return clarification(campaign_id, version, action, predicted)
            intent = explicit_intent or predicted["intent"]
            confidence = 1.0 if explicit_intent else predicted["confidence"]
            if explicit_intent:
                confirmed = predicted
        outcome = engine.resolve(state, action, intent)
        view = engine.describe(state)
        if outcome.get("referee"):
            prose, source = self.narrator.improvise(view, action, outcome["narration"], recent, outcome["facts"],
                                                   opening=opening, earlier=earlier, referee=True)
        elif outcome.get("authoritative"):
            prose, source = outcome["narration"], "local"
        elif engine is story:
            prose, source = self.narrator.improvise(view, action, outcome["narration"], recent, outcome.get("facts", []),
                                                  opening=opening, earlier=earlier)
        else:
            prose, source = self.narrator.narrate(intent, outcome, view)

        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            if not self.check_turn(db, campaign_id, request_id, action):
                self.check_version(self.find(db, campaign_id), version)
                db.execute(
                    """UPDATE campaigns SET state = ?, version = version + 1,
                       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?""",
                    (json.dumps(state), campaign_id),
                )
                cursor = db.execute(
                    """INSERT INTO turns(campaign_id, request_id, action, intent, confidence, narration, roll, source)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                    (campaign_id, request_id, action, intent, confidence, prose,
                     json.dumps(outcome["roll"]) if outcome.get("roll") else None, source),
                )
                if engine is story:
                    story_memory.backfill(db, campaign_id)
                if confirmed is not None:
                    db.execute(
                        """INSERT INTO intent_confirmations(turn_id, intent, suggested_intent, confidence)
                           VALUES (?, ?, ?, ?)""",
                        (cursor.lastrowid, intent, confirmed["intent"], confirmed["confidence"]),
                    )
        return self.get(campaign_id)

    @staticmethod
    def check_turn(db, campaign_id, request_id, action):
        prior = db.execute("SELECT action FROM turns WHERE campaign_id = ? AND request_id = ?",
                           (campaign_id, request_id)).fetchone()
        if prior is not None and prior["action"] != action:
            raise RequestError(409, "That request ID was already used for another action.")
        return prior is not None

    @staticmethod
    def check_version(record, version):
        if record["version"] != version:
            raise RequestError(409, "The campaign advanced in another tab. Review the latest turn and try again.")

    def feedback(self, campaign_id, turn_id, body):
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            self.find(db, campaign_id)
            turn = db.execute(
                "SELECT action FROM turns WHERE campaign_id = ? AND id = ?", (campaign_id, turn_id),
            ).fetchone()
            if turn is None or turn["action"] is None:
                raise RequestError(404, "That player turn could not be found.")
            previous = db.execute("SELECT intent, note, rating FROM feedback WHERE turn_id = ?", (turn_id,)).fetchone()
            values = dict(previous) if previous else {"intent": None, "note": None, "rating": None}
            for key, limit in (("intent", 32), ("note", 600), ("rating", 16)):
                if key in body:
                    values[key] = clean_text(body[key], key.capitalize(), limit, required=False)
            if values["intent"] is not None and values["intent"] not in game.INTENTS:
                raise RequestError(400, "Choose an intent from the list.")
            if values["rating"] not in (None, "helpful", "rough"):
                raise RequestError(400, "Choose helpful or rough for the rating.")
            if any(values.values()):
                db.execute(
                    """INSERT INTO feedback(turn_id, intent, note, rating) VALUES (?, ?, ?, ?)
                       ON CONFLICT(turn_id) DO UPDATE SET intent = excluded.intent, note = excluded.note,
                       rating = excluded.rating, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')""",
                    (turn_id, values["intent"], values["note"], values["rating"]),
                )
            elif previous:
                db.execute("DELETE FROM feedback WHERE turn_id = ?", (turn_id,))
        feedback = {key: value for key, value in values.items() if value is not None}
        return {**self.get(campaign_id), "turn_feedback": {"id": turn_id, "feedback": feedback or None}}

    def review(self):
        with self.connect() as db:
            rows = db.execute(
                """SELECT turns.campaign_id, turns.id, turns.action, turns.narration, turns.intent AS original_intent,
                          turns.confidence, turns.source, feedback.intent AS corrected_intent, feedback.rating,
                          feedback.note, intent_confirmations.intent AS confirmed_intent,
                          intent_confirmations.suggested_intent, intent_confirmations.confidence AS model_confidence
                   FROM turns LEFT JOIN feedback ON feedback.turn_id = turns.id
                   LEFT JOIN intent_confirmations ON intent_confirmations.turn_id = turns.id
                   WHERE turns.action IS NOT NULL AND (feedback.turn_id IS NOT NULL OR turns.intent = 'other'
                         OR turns.confidence < 0.35 OR turns.source = 'fallback' OR intent_confirmations.turn_id IS NOT NULL)
                   ORDER BY coalesce(feedback.updated_at, intent_confirmations.created_at, '') DESC, turns.id DESC LIMIT 30""",
            )
            return [dict(row) for row in rows]


class GameServer(ThreadingHTTPServer):
    def __init__(self, address, handler):
        self.workers = BoundedSemaphore(HTTP_WORKERS)
        super().__init__(address, handler)

    def process_request(self, request, client_address):
        if not self.workers.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except BaseException:
            self.workers.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.workers.release()

    def handle_error(self, request, client_address):
        print("Brackenreach closed an interrupted local connection.", file=sys.stderr)


class Handler(BaseHTTPRequestHandler):
    timeout = 10

    def version_string(self):
        return "Brackenreach"

    def log_message(self, format, *args):
        # Campaign IDs and request paths belong in saves, not launcher logs.
        pass

    def reply(self, status, content, mime):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", len(content))
        self.send_header("Cache-Control", "no-store" if mime.startswith("application/json") else "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Content-Security-Policy", "default-src 'self'; object-src 'none'; frame-ancestors 'none'; "
                         "base-uri 'none'; form-action 'self'")
        self.end_headers()
        self.wfile.write(content)

    def send_json(self, status, payload):
        self.reply(status, json.dumps(payload, ensure_ascii=True).encode("utf-8"), "application/json; charset=utf-8")

    def body(self):
        if self.headers.get_all("Transfer-Encoding") or self.headers.get_all("Content-Encoding"):
            raise RequestError(400, "Send an uncompressed JSON request with a content length.")
        content_types = self.headers.get_all("Content-Type", [])
        if len(content_types) != 1 or self.headers.get_content_type() != "application/json":
            raise RequestError(415, "Send a JSON request.")
        lengths = self.headers.get_all("Content-Length", [])
        if len(lengths) != 1 or not re.fullmatch(r"[0-9]{1,10}", lengths[0]):
            raise RequestError(400, "Invalid request size.")
        length = int(lengths[0])
        if not 0 < length <= MAX_BODY:
            raise RequestError(400 if length <= 0 else 413, "Invalid request size.")
        data = self.rfile.read(length)
        if len(data) != length:
            raise RequestError(400, "The request body is incomplete.")
        try:
            payload = json.loads(data.decode("utf-8"))
        except (ValueError, RecursionError) as error:
            raise RequestError(400, "Invalid JSON request.") from error
        if not isinstance(payload, dict):
            raise RequestError(400, "Send a JSON object.")
        return payload

    def check_game_request(self, host):
        origins = self.headers.get_all("Origin", [])
        fetch_sites = self.headers.get_all("Sec-Fetch-Site", [])
        if (self.headers.get_all(GAME_CLIENT_HEADER) != [GAME_CLIENT_VALUE]
                or (origins and origins != [f"http://{host}"])
                or (fetch_sites and fetch_sites != ["same-origin"])):
            raise RequestError(403, "Open the local game page to use the game API.")

    def handle_request(self, method):
        try:
            hosts = {f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"}
            if self.server.server_port == 80:
                hosts.update({"127.0.0.1", "localhost"})
            requested_hosts = self.headers.get_all("Host", [])
            if len(requested_hosts) != 1 or requested_hosts[0] not in hosts:
                raise RequestError(403, "Open the game through its local address.")
            path = self.path.partition("?")[0]
            if path.startswith("/api/"):
                self.check_game_request(requested_hosts[0])
            if method == "GET" and path in STATIC:
                asset = ROOT / "static" / STATIC[path]
                if not asset.is_file():
                    raise RequestError(404, "Game asset not found.")
                mime = mimetypes.guess_type(asset.name)[0] or "application/octet-stream"
                if mime.startswith("text/") or mime == "application/javascript":
                    mime += "; charset=utf-8"
                self.reply(HTTPStatus.OK, asset.read_bytes(), mime)
                return
            code, payload = self.route(method, path)
            self.send_json(code, payload)
        except (RequestError, saves.SaveSlotError) as error:
            self.send_json(error.status, {"error": str(error)})
        except (BrokenPipeError, ConnectionResetError):
            pass
        except TimeoutError:
            self.send_json(408, {"error": "The request timed out. Try again."})
        except Exception as error:
            print(f"Brackenreach request failed ({type(error).__name__}).", file=sys.stderr)
            self.send_json(500, {"error": "The game hit an error. Try again from the game page."})

    def route(self, method, path):
        service = self.server.campaigns
        if path == "/api/characters" and method == "GET":
            return 200, character.catalog()
        if path == "/api/characters/preview" and method == "POST":
            body = self.body()
            return 200, {"hero": character_preview(body, mode=body.get("mode", "adventure"))}
        if path == "/api/characters/appearance" and method == "POST":
            return 200, service.preview_appearance(self.body())
        if path == "/api/story/preview" and method == "POST":
            return 200, service.preview_story(self.body())
        if path == "/api/campaigns":
            return (200, service.list()) if method == "GET" else (201, service.create(self.body()))
        restart_route = RESTART_ROUTE.fullmatch(path)
        if method == "POST" and restart_route:
            return 200, service.restart(int(restart_route[1]), self.body())
        history_route = HISTORY_ROUTE.fullmatch(path)
        if method == "GET" and history_route:
            return 200, service.history(history_route[1], int(history_route[2]))
        route = CAMPAIGN_ROUTE.fullmatch(path)
        if route:
            campaign_id, suffix, turn_id = route.groups()
            if method == "GET" and suffix is None:
                return 200, service.get(campaign_id)
            if method == "POST" and suffix == "/coach":
                return 200, service.coach_answer(campaign_id, self.body())
            if method == "POST" and suffix == "/turns":
                return 200, service.turn(campaign_id, self.body())
            if method == "POST" and turn_id:
                return 200, service.feedback(campaign_id, int(turn_id), self.body())
        raise RequestError(404, "That page could not be found.")

    def do_GET(self):
        self.handle_request("GET")

    def do_POST(self):
        self.handle_request("POST")


def make_server(port=8765, database=DEFAULT_DATABASE, narrator=None):
    server = GameServer(("127.0.0.1", port), Handler)
    try:
        server.campaigns = Campaigns(database, narrator if narrator is not None else Narrator.from_environment())
    except Exception:
        server.server_close()
        raise
    return server


def main(*, narrator=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, help="Listen on this local port (default: 8765, or a free port if busy).")
    parser.add_argument("--db", type=Path, default=DEFAULT_DATABASE, help="Path to the campaign database.")
    parser.add_argument("--open", action=argparse.BooleanOptionalAction, help="Open the game in your default browser.")
    parser.add_argument("--review", action="store_true", help="Print feedback and uncertain turns for review.")
    args = parser.parse_args()
    if args.review:
        review = Campaigns(args.db, Narrator()).review() if args.db.is_file() else []
        print(json.dumps(review, indent=2))
        return
    if args.port is not None and not 0 <= args.port <= 65_535:
        parser.error("port must be between 0 and 65535")
    try:
        server = make_server(args.port if args.port is not None else 8765, args.db, narrator=narrator)
    except OSError as error:
        address_in_use = error.errno in (EADDRINUSE, 10048) or getattr(error, "winerror", None) == 10048
        if args.port is not None or not address_in_use:
            raise
        server = make_server(0, args.db, narrator=narrator)
    with server:
        address = f"http://127.0.0.1:{server.server_port}"
        print(f"Brackenreach is running at {address}", flush=True)
        print("Close this window or press Ctrl+C to stop the game.", flush=True)
        if args.open:
            try:
                webbrowser.open(address)
            except (webbrowser.Error, OSError):
                print("Open the address above in your browser.", file=sys.stderr)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nBrackenreach closed.")


if __name__ == "__main__":
    main()
