import json
import sqlite3
import unittest

from brackenreach import character
from brackenreach import game
from brackenreach import saves
from brackenreach import story


BASE_SCHEMA = """
CREATE TABLE campaigns (
    id TEXT PRIMARY KEY, version INTEGER NOT NULL DEFAULT 0,
    state TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE turns (
    id INTEGER PRIMARY KEY, campaign_id TEXT NOT NULL REFERENCES campaigns(id),
    narration TEXT NOT NULL
);
"""


class SaveSlotTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.executescript(BASE_SCHEMA + saves.SAVES_SCHEMA)

    def insert(self, campaign_id, state, *, slot=None, version=0):
        self.db.execute("INSERT INTO campaigns(id, state, version) VALUES (?, ?, ?)",
                        (campaign_id, json.dumps(state), version))
        engine = story if "story" in state else game
        self.db.execute("INSERT INTO turns(campaign_id, narration) VALUES (?, ?)",
                        (campaign_id, engine.opening(state)))
        if slot is not None:
            saves.link(self.db, campaign_id, slot, state["hero"])

    def active_slot_numbers(self):
        return {row["id"]: row["slot"] for row in saves.active_slots(self.db)}

    def test_legacy_overflow_preserved_and_custom_hero_restarts_at_full_health(self):
        original = character.build("Tamsin", {"race": "elf", "class": "ranger", "subclass": "mire-stalker"})
        progressed = game.new_game("Tamsin", {**original, "hp": 1, "inventory": [*original["inventory"], game.TOKEN]})
        progressed["location"] = "reedbank"
        with self.db:
            self.insert("custom", progressed, version=7)
            for index in range(1, saves.SLOT_COUNT + 2):
                self.insert(f"legacy-{index}", game.new_game(f"Wayfarer {index}"))
            saves.migrate(self.db)
            saves.migrate(self.db)

        self.assertEqual(len(saves.active_slots(self.db)), saves.SLOT_COUNT + 2)
        self.assertEqual(saves.display_count(self.db), saves.SLOT_COUNT + 3)
        self.assertEqual(self.active_slot_numbers()["custom"], 1)
        with self.db:
            self.db.execute("BEGIN IMMEDIATE")
            restarted = saves.restart(self.db, 1, "custom", 7)
        new_state = json.loads(self.db.execute("SELECT state FROM campaigns WHERE id = ?", (restarted,)).fetchone()[0])
        self.assertEqual(new_state, game.new_game("Tamsin", original))
        old_state = json.loads(self.db.execute("SELECT state FROM campaigns WHERE id = 'custom'").fetchone()[0])
        self.assertEqual(old_state, progressed)

    def test_selected_slot_restarts_without_touching_other_saves_or_remigrating_archive(self):
        hero = game.new_game("Arlen")
        other = game.new_game("Della")
        with self.db:
            self.insert("arlen", hero, slot=4)
            self.insert("della", other, slot=5, version=9)
            self.db.execute("UPDATE campaigns SET version = 7 WHERE id = 'arlen'")
            self.db.execute("INSERT INTO turns(campaign_id, narration) VALUES ('arlen', 'Old tale')")
        with self.db:
            self.db.execute("BEGIN IMMEDIATE")
            restarted = saves.restart(self.db, 4, "arlen", 7)
        with self.db:
            saves.migrate(self.db)

        rows = saves.active_slots(self.db)
        self.assertEqual([(row["slot"], row["id"], row["version"]) for row in rows],
                         [(4, restarted, 0), (5, "della", 9)])
        self.assertEqual(json.loads(rows[1]["state"]), other)
        self.assertNotIn("arlen", self.active_slot_numbers())
        self.assertEqual(self.db.execute("SELECT count(*) FROM turns WHERE campaign_id = 'arlen'").fetchone()[0], 2)
        self.assertEqual(self.db.execute("SELECT count(*) FROM turns WHERE campaign_id = ?", (restarted,)).fetchone()[0], 1)

    def test_slot_validates_occupancy_and_refuses_stale_or_empty_restart(self):
        with self.db:
            self.insert("first", game.new_game("Tamsin"), slot=1, version=4)
        self.assertEqual(saves.reserve(self.db), 2)
        self.assertEqual(saves.reserve(self.db, 6), 6)
        for slot, status in ((1, 409), (True, 400), (7, 400), (1 << 64, 400)):
            with self.subTest(slot=slot), self.assertRaises(saves.SaveSlotError) as error:
                saves.reserve(self.db, slot)
            self.assertEqual(error.exception.status, status)
        for slot, campaign_id, version, status in ((1, "first", 3, 409), (1, "earlier", 4, 409),
                                                 (2, "first", 4, 404), (1, "first", True, 400)):
            with self.subTest(slot=slot, campaign_id=campaign_id, version=version):
                with self.assertRaises(saves.SaveSlotError) as error:
                    saves.restart(self.db, slot, campaign_id, version)
                self.assertEqual(error.exception.status, status)
        self.assertEqual(self.active_slot_numbers()["first"], 1)

    def test_restarting_an_open_story_preserves_its_premise_and_style(self):
        hero = character.build("Avery", {"gender": "nonbinary"}, mode="general")
        premise = "Keep a library of memories underneath a frozen lake."
        state = story.new_story(hero, premise, open_story=True)
        with self.db:
            self.insert("open", state, slot=1, version=5)
        with self.db:
            self.db.execute("BEGIN IMMEDIATE")
            restarted = saves.restart(self.db, 1, "open", 5)
        rows = saves.active_slots(self.db)
        self.assertEqual([(row["id"], row["slot"], row["version"]) for row in rows], [(restarted, 1, 0)])
        fresh = json.loads(rows[0]["state"])
        self.assertEqual(fresh, state)
        self.assertEqual(fresh["story"]["style"], "open")
        self.assertEqual(self.db.execute("SELECT narration FROM turns WHERE campaign_id = ?", (restarted,)).fetchone()[0],
                         story.opening(fresh))

    def test_full_initial_slots_offer_one_more_slot(self):
        self.assertEqual(saves.display_count(self.db), saves.SLOT_COUNT)
        with self.db:
            for index in range(1, saves.SLOT_COUNT + 1):
                self.insert(f"save-{index}", game.new_game("Wayfarer"), slot=index)
        self.assertEqual(saves.display_count(self.db), saves.SLOT_COUNT + 1)
        self.assertEqual(saves.reserve(self.db), saves.SLOT_COUNT + 1)
        self.assertEqual(saves.reserve(self.db, saves.SLOT_COUNT + 1), saves.SLOT_COUNT + 1)
        with self.assertRaises(saves.SaveSlotError) as error:
            saves.reserve(self.db, saves.SLOT_COUNT + 2)
        self.assertEqual(error.exception.status, 400)

    def test_restart_failure_rolls_back_slot_and_does_not_orphan_campaign(self):
        with self.db:
            self.insert("first", game.new_game("Tamsin"), slot=1)
        self.db.executescript("""
            CREATE TRIGGER reject_opening BEFORE INSERT ON turns
            WHEN NEW.campaign_id <> 'first' BEGIN SELECT RAISE(ABORT, 'Opening failed'); END;
        """)
        with self.assertRaises(sqlite3.IntegrityError):
            with self.db:
                self.db.execute("BEGIN IMMEDIATE")
                saves.restart(self.db, 1, "first", 0)
        self.assertEqual(self.active_slot_numbers()["first"], 1)
        self.assertEqual(self.db.execute("SELECT count(*) FROM campaigns").fetchone()[0], 1)


if __name__ == "__main__":
    unittest.main()
