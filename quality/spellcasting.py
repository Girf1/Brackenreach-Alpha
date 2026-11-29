from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from brackenreach import character, spellbook
from brackenreach.app import Campaigns
from brackenreach.narrator import Narrator


class TabletopRulesTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.database = Path(directory.name) / "campaigns.sqlite3"
        self.service = Campaigns(self.database, Narrator())
        self.campaign = self.service.create({
            "slot": 1, "hero": "Astrid", "premise": "A tabletop fantasy expedition to a library of glass.",
            "character_mode": "adventure", "character_focus": "tabletop",
            "character": {"class": "wizard", "subclass": "veilweaver", "equipment": {"accessory": "herbal-brooch"}},
        })

    def act(self, action):
        body = {"action": action, "version": self.campaign["version"], "request_id": f"turn-{self.campaign['version']}"}
        self.campaign = self.service.turn(self.campaign["id"], body)
        return body

    def test_cast_focus_is_idempotent_and_persists_through_reload(self):
        self.assertEqual([entry["id"] for entry in self.campaign["hero"]["spellbook"]], ["wicklight", "mirror-reed"])
        request = self.act("Cast Mirror Reed beside the lectern")
        self.assertEqual(self.campaign["magic"]["focus"], 2)
        reopened = Campaigns(self.database, Narrator())
        loaded = reopened.turn(self.campaign["id"], request)
        self.assertEqual(loaded["magic"], {"focus": 2, "max_focus": 3})
        self.assertIn("You cast Mirror Reed", loaded["turns"][-1]["narration"])
        self.act("Cast Mirror Reed")
        self.act("Cast Mirror Reed")
        self.act("Cast Mirror Reed")
        self.assertIn("No spell takes effect", self.campaign["turns"][-1]["narration"])
        self.assertEqual(self.campaign["magic"]["focus"], 0)
        self.act("Cast Wicklight")
        self.assertIn("You cast Wicklight", self.campaign["turns"][-1]["narration"])
        self.assertEqual(self.campaign["magic"]["focus"], 0)
        self.act("Recover spell focus")
        self.assertEqual(self.campaign["magic"]["focus"], 3)

    def test_preparation_and_restart_keep_the_original_loadout(self):
        with self.assertRaises(ValueError):
            character.build("Neri", {"class": "wizard", "spells": ["wicklight", "wicklight"]})
        with self.assertRaises(ValueError):
            character.build("Neri", {"class": "fighter", "spells": ["wicklight", "mirror-reed"]})
        for role in character.CLASSES:
            for subclass in role["subclasses"]:
                prepared = spellbook.prepare(role["id"], subclass["id"], None)
                self.assertTrue(set(spell["id"] for spell in prepared) <= set(spellbook.CLASS_SPELLS.get(role["id"], ())))
        self.act("Cast Mirror Reed")
        reset = self.service.restart(1, {"campaign_id": self.campaign["id"], "version": self.campaign["version"]})
        self.assertEqual(reset["hero"], self.campaign["hero"])
        self.assertEqual(reset["magic"]["focus"], 3)

    def test_checks_use_character_stats_and_story_characters_have_no_dice(self):
        with patch("brackenreach.game.random.randint", return_value=12):
            self.act("Roll Insight DC 15")
        roll = self.campaign["turns"][-1]["roll"]
        bonus = self.campaign["hero"]["abilities"]["Insight"]
        self.assertEqual((roll["die"], roll["modifier"], roll["total"], roll["target"]), (12, bonus, 12 + bonus, 15))
        self.campaign = self.service.create({"hero": "Ren", "premise": "Write for the local newspaper.", "slot": 2})
        self.act("Roll Insight DC 15")
        self.assertIsNone(self.campaign["turns"][-1]["roll"])
        self.assertIsNone(self.campaign["magic"])
