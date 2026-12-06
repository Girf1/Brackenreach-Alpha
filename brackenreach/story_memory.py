"""Find relevant older scenes without putting the whole journal in the model prompt."""

import re
import unicodedata

from .story import is_recall


SCHEMA = """
CREATE TABLE IF NOT EXISTS story_memory_terms (
    campaign_id TEXT NOT NULL REFERENCES campaigns(id),
    term TEXT NOT NULL,
    turn_id INTEGER NOT NULL REFERENCES turns(id) ON DELETE CASCADE,
    strength INTEGER NOT NULL,
    PRIMARY KEY(campaign_id, term, turn_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS story_memory_turn ON story_memory_terms(turn_id);
CREATE TABLE IF NOT EXISTS story_memory_progress (
    campaign_id TEXT PRIMARY KEY REFERENCES campaigns(id),
    turn_id INTEGER NOT NULL
);
"""

ARCHIVE_BYTES = 2_000
ARCHIVE_TURNS = 5
WORD = re.compile(r"[^\W_]+")
STOP = frozenset("""
about again all also am an and any are as at back be been being before but by can could did do does down
each earlier earliest first for from had has have he her here him his how i if in into is it its last later
look me more most my next no not of on one only or our out over past please really remember remind said say
she should so some that the their them then there these they thing this those through to too up us very was
we well were what when where which who why will with would you your
""".split())
TOPICS = {
    "person": re.compile(r"\b(?:npc|person|people|meet|met|introduc\w*|named|name (?:is|was)|"
                         r"lookout|captain|neighbou?r|partner|mayor|merchant|customer|crew)\b", re.I),
    "promise": re.compile(r"\b(?:promis\w*|pledge\w*|oath|swore|swear|vow\w*|commitment|owed?|"
                          r"(?:i|we)(?:'ll|’ll| will) (?:bring|deliver|return|send|repay))\b", re.I),
    "decision": re.compile(r"\b(?:decid\w*|decision\w*|choos\w*|chose|choice\w*|pick\w*|vot\w*|"
                           r"agreed|agreement|dealt|rejected|declined|accepted|appointed|named|signed|"
                           r"renamed|refused|rather than|instead of|settled on|plan\w*|password)\b", re.I),
}
NAMED_SPEAKER = re.compile(r"\b[A-Z][^\W\d_]+(?:\s+[A-Z][^\W\d_]+){0,2}\s+"
                           r"(?:speaks|looks|nods|asks|answers|says|tells|waves|greets|replies)\b")
EARLY = re.compile(r"\b(?:first|earliest|original(?:ly)?|at the (?:start|beginning)|initial(?:ly)?)\b", re.I)
CALLBACK = re.compile(r"\b(?:remind (?:me|us)|read back|said before|"
                      r"when we first|what did|who (?:was|did)|which .{0,25} did)\b", re.I)
SENTENCES = re.compile(r"(?<=[.!?])\s+|\n+")
CONSTRAINT_QUERY = re.compile(r"\b(?:boundar(?:y|ies)|conditions?|constraints?|limits?|rules?)\b", re.I)
CONSTRAINT_TERMS = ("agreed", "allowed", "avoid", "cannot", "forbidden", "never", "require", "unless")
CORRECTION = re.compile(
    r"\b(?:actually|correction|make that|instead|reschedul\w*|"
    r"(?:mon|tues|wednes|thurs|fri|satur|sun)day works)\b", re.I,
)
CORRECTION_GENERIC_TERMS = frozenset(
    "change changed current decided decision deliver delivery latest original promise promised return send".split()
)


def words(text):
    normalized = unicodedata.normalize("NFKD", text.casefold())
    normalized = "".join(letter for letter in normalized if not unicodedata.combining(letter))
    return dict.fromkeys(word for word in WORD.findall(normalized) if len(word) > 1 and word not in STOP)


def index_turn(db, campaign_id, turn_id, action, narration):
    if is_recall(action):
        return
    weights = dict.fromkeys(words(narration), 1)
    weights.update(dict.fromkeys(words(action), 3))
    if not CALLBACK.search(action):
        for topic, pattern in TOPICS.items():
            if pattern.search(action):
                weights[f"topic:{topic}"] = 9
            elif pattern.search(narration):
                weights[f"topic:{topic}"] = 3
        if NAMED_SPEAKER.search(narration):
            weights.setdefault("topic:person", 3)
    db.executemany("INSERT OR REPLACE INTO story_memory_terms VALUES (?, ?, ?, ?)",
                   ((campaign_id, term, turn_id, strength) for term, strength in weights.items()))


def index_through(db, campaign_id, turn_id):
    db.execute("""INSERT INTO story_memory_progress(campaign_id, turn_id) VALUES (?, ?)
                  ON CONFLICT(campaign_id) DO UPDATE SET turn_id = excluded.turn_id""", (campaign_id, turn_id))


def backfill(db, campaign_id):
    prior = db.execute("SELECT turn_id FROM story_memory_progress WHERE campaign_id = ?", (campaign_id,)).fetchone()
    turn_id = prior[0] if prior else 0
    rows = db.execute("""SELECT id, action, narration FROM turns
                         WHERE campaign_id = ? AND id > ? AND action IS NOT NULL ORDER BY id""", (campaign_id, turn_id))
    for turn_id, action, narration in rows:
        index_turn(db, campaign_id, turn_id, action, narration)
    if prior is None or turn_id != prior[0]:
        index_through(db, campaign_id, turn_id)


def excerpt(narration, query):
    if len(narration) <= 280:
        return narration
    return max(SENTENCES.split(narration), key=lambda sentence: len(set(words(sentence)) & query))[:280]


def next_corrections(db, campaign_id, before, anchors):
    corrections = {}
    for turn_id in list(anchors)[:3]:
        following = db.execute("""SELECT id, action, narration FROM turns
                                  WHERE campaign_id = ? AND id > ? AND id < ? AND action IS NOT NULL
                                  ORDER BY id LIMIT 2""", (campaign_id, turn_id, before))
        for candidate, action, narration in following:
            if not is_recall(action) and (CORRECTION.search(action) or CORRECTION.search(narration)):
                corrections[candidate] = None
    return corrections


def later_corrections(db, campaign_id, before, anchors, query):
    corrections = {}
    for anchor in list(anchors)[:3]:
        row = db.execute("SELECT action FROM turns WHERE campaign_id = ? AND id = ?",
                         (campaign_id, anchor)).fetchone()
        if row is None or not row[0]:
            continue
        anchor_terms = list(words(row[0]))[:24]
        if len(anchor_terms) < 2:
            continue
        placeholders = ",".join("?" for _ in anchor_terms)
        focus = [term for term in anchor_terms if term in query and term not in CORRECTION_GENERIC_TERMS]
        focus_placeholders = ",".join("?" for _ in focus)
        focus_order = f"max(memory.term IN ({focus_placeholders})) DESC, " if focus else ""
        # Match what the player said about the same subject, without scanning the full journal prose.
        related = db.execute(f"""SELECT journal.id, journal.action
                                 FROM story_memory_terms AS memory JOIN turns AS journal
                                 ON journal.id = memory.turn_id AND journal.campaign_id = memory.campaign_id
                                 WHERE memory.campaign_id = ? AND journal.id > ? AND journal.id < ?
                                   AND memory.strength = 3 AND memory.term IN ({placeholders})
                                   AND EXISTS (SELECT 1 FROM story_memory_terms AS cue
                                               WHERE cue.campaign_id = memory.campaign_id AND cue.turn_id = journal.id
                                                 AND cue.strength = 3 AND (cue.term IN ('actually', 'correction', 'make',
                                                                                      'instead', 'works')
                                                                          OR cue.term GLOB 'reschedul*'))
                                 GROUP BY journal.id, journal.action HAVING count(*) >= 2
                                 ORDER BY {focus_order}journal.id DESC LIMIT 16""",
                             (campaign_id, anchor, before, *anchor_terms, *focus))
        for turn_id, candidate in related:
            if candidate and CORRECTION.search(candidate) and not is_recall(candidate):
                corrections[turn_id] = None
                break
    return corrections


def retrieve(db, campaign_id, action, before):
    if not action or before is None:
        return []
    query = set(list(words(action))[:18])
    topics = [f"topic:{topic}" for topic, pattern in TOPICS.items() if pattern.search(action)]
    ordering = "ASC" if EARLY.search(action) else "DESC"
    recall = is_recall(action)
    hits = {}
    if recall or CALLBACK.search(action) or ordering == "ASC":
        for topic in topics:
            row = db.execute(f"""SELECT turn_id FROM story_memory_terms AS memory JOIN turns AS journal
                                 ON journal.id = memory.turn_id AND journal.campaign_id = memory.campaign_id
                                 WHERE memory.campaign_id = ? AND term = ? AND turn_id < ?
                                 ORDER BY strength DESC, turn_id {ordering} LIMIT 1""",
                             (campaign_id, topic, before)).fetchone()
            if row:
                hits[row[0]] = None
    constraint_terms = CONSTRAINT_TERMS if recall and CONSTRAINT_QUERY.search(action) else ()
    terms = list(dict.fromkeys([*sorted(query), *topics, *constraint_terms]))
    if terms:
        placeholders = ",".join("?" for _ in terms)
        rows = db.execute(f"""SELECT turn_id FROM story_memory_terms AS memory JOIN turns AS journal
                              ON journal.id = memory.turn_id AND journal.campaign_id = memory.campaign_id
                              WHERE memory.campaign_id = ? AND turn_id < ? AND term IN ({placeholders})
                              GROUP BY turn_id ORDER BY sum(strength) DESC, turn_id {ordering} LIMIT ?""",
                          (campaign_id, before, *terms, ARCHIVE_TURNS * 2))
        ranked = dict.fromkeys(row[0] for row in rows)
        if recall:
            # Keep the original anchors fixed while adding revised decisions to their evidence.
            anchors = tuple(hits or list(ranked)[:2])
            hits.update(dict.fromkeys(anchors))
            hits.update(later_corrections(db, campaign_id, before, anchors, query))
            hits.update(next_corrections(db, campaign_id, before, anchors))
        hits.update(ranked)
    evidence = []
    remaining = ARCHIVE_BYTES
    seen = set()
    for turn_id in hits:
        row = db.execute("SELECT action, narration FROM turns WHERE campaign_id = ? AND id = ?",
                         (campaign_id, turn_id)).fetchone()
        if row is None or is_recall(row[0]):
            continue
        action, narration = row
        narration = excerpt(narration, query)
        length = len(action.encode()) + len(narration.encode())
        if (action, narration) not in seen and length <= remaining:
            seen.add((action, narration))
            evidence.append({"turn_id": turn_id, "action": action, "narration": narration})
            remaining -= length
        if len(evidence) == ARCHIVE_TURNS:
            break
    return sorted(evidence, key=lambda event: event["turn_id"])
