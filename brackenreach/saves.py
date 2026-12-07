"""Persistent save slots and restartable campaign runs."""

import json
from uuid import uuid4

from . import game, story


SLOT_COUNT = 6
QUEST_ITEMS = {game.TOKEN, game.KEY, game.LEDGER, "Cut ferry bell rope"}
SAVES_SCHEMA = """
CREATE TABLE IF NOT EXISTS campaign_slots (
    campaign_id TEXT PRIMARY KEY REFERENCES campaigns(id),
    slot INTEGER NOT NULL CHECK (slot > 0),
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    initial_hero TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS current_campaign_per_slot ON campaign_slots(slot) WHERE active = 1;
"""


class SaveSlotError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def _first_available(occupied):
    for slot in range(1, len(occupied) + 2):
        if slot not in occupied:
            return slot


def _occupied_slots(db):
    return {row[0] for row in db.execute("SELECT slot FROM campaign_slots WHERE active = 1")}


def _display_count(occupied):
    limit = max(SLOT_COUNT, max(occupied, default=0))
    return limit + 1 if len(occupied) == limit else limit


def display_count(db):
    """Keep a free creation slot visible when the current range fills up."""
    return _display_count(_occupied_slots(db))


def _original_hero(state):
    hero = state["hero"]
    if hero.get("grounded"):
        return hero.copy()
    if "equipment" in hero:
        inventory = [item["name"] for item in hero["equipment"].values()
                     if item["look"] not in {"bare", "empty"}]
    else:
        inventory = [item for item in hero["inventory"] if item not in QUEST_ITEMS]
    return {**hero, "hp": hero["max_hp"], "inventory": inventory}


def migrate(db):
    """Assign unlinked legacy campaigns to slots without moving existing entries."""
    occupied = _occupied_slots(db)
    legacy = db.execute(
        """SELECT c.id, c.state FROM campaigns AS c
           WHERE NOT EXISTS (SELECT 1 FROM campaign_slots AS s WHERE s.campaign_id = c.id)
           ORDER BY c.rowid"""
    ).fetchall()
    for campaign_id, state in legacy:
        slot = _first_available(occupied)
        link(db, campaign_id, slot, _original_hero(json.loads(state)))
        occupied.add(slot)


def reserve(db, requested_slot=None):
    """Find an empty slot within the current range while the caller holds a write lock."""
    occupied = _occupied_slots(db)
    if requested_slot is None:
        return _first_available(occupied)
    if type(requested_slot) is not int or not 1 <= requested_slot <= _display_count(occupied):
        raise SaveSlotError(400, "Choose a valid save slot.")
    if requested_slot in occupied:
        raise SaveSlotError(409, "That save slot is already in use.")
    return requested_slot


def link(db, campaign_id, slot, hero):
    db.execute(
        "INSERT INTO campaign_slots(campaign_id, slot, initial_hero) VALUES (?, ?, ?)",
        (campaign_id, slot, json.dumps(hero)),
    )


def active_slots(db):
    return db.execute(
        """SELECT s.slot, c.id, c.version, c.state, c.updated_at
           FROM campaign_slots AS s JOIN campaigns AS c ON c.id = s.campaign_id
           WHERE s.active = 1 ORDER BY s.slot"""
    ).fetchall()


def restart(db, slot, expected_id, expected_version):
    """Start a fresh run in the selected slot and archive its previous run."""
    if type(slot) is not int or not 1 <= slot < 2 ** 63:
        raise SaveSlotError(400, "Choose a valid save slot.")
    if not isinstance(expected_id, str) or not expected_id or type(expected_version) is not int or expected_version < 0:
        raise SaveSlotError(400, "Reload the save list before restarting this slot.")
    current = db.execute(
        """SELECT c.id, c.version, s.initial_hero, c.state
           FROM campaign_slots AS s JOIN campaigns AS c ON c.id = s.campaign_id
           WHERE s.slot = ? AND s.active = 1""", (slot,),
    ).fetchone()
    if current is None:
        raise SaveSlotError(404, "That save slot is empty.")
    campaign_id, version, initial_hero, saved_state = current
    if (campaign_id, version) != (expected_id, expected_version):
        raise SaveSlotError(409, "This save slot changed. Reopen it before restarting.")

    hero = json.loads(initial_hero)
    route = json.loads(saved_state).get("story") or {}
    premise = route.get("premise")
    if premise:
        state = story.new_story(hero, premise, open_story=route.get("style") == "open",
                                character_focus=route.get("character_focus"), play_mode=route.get("play_mode"))
    else:
        state = game.new_game(hero["name"], hero)
    new_id = uuid4().hex
    db.execute("UPDATE campaign_slots SET active = 0 WHERE campaign_id = ?", (campaign_id,))
    db.execute("INSERT INTO campaigns(id, state) VALUES (?, ?)", (new_id, json.dumps(state)))
    db.execute("INSERT INTO turns(campaign_id, narration) VALUES (?, ?)", (new_id, (story if premise else game).opening(state)))
    link(db, new_id, slot, hero)
    return new_id
