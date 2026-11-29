import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import MagicMock

from brackenreach.app import Campaigns, RequestError
from brackenreach.character import build, catalog
from brackenreach.character_profile import setup
from brackenreach.narrator import Narrator


FAMILY_PREMISE = "I want to run my own bakery, starting out as a 9-year-old named Min. My grandmother teaches me to bake."
FANTASY_PREMISE = (
    "A D&D campaign in a broken moon kingdom. I play Nyra, a non-binary tiefling wizard "
    "with braided silver hair and violet eyes."
)


class CharacterProfiles(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory(prefix="brackenreach-characters-")
        self.addCleanup(temporary.cleanup)
        self.database = Path(temporary.name) / "fiction.sqlite3"
        self.service = Campaigns(self.database, Narrator())

    def test_tabletop_seed_and_non_tabletop_override(self):
        suggested = setup(FANTASY_PREMISE, catalog())
        self.assertEqual((suggested["mode"], suggested["focus"], suggested["name"]), ("adventure", "tabletop", "Nyra"))
        self.assertEqual(suggested["choices"], {
            "race": "tiefling", "class": "wizard", "gender": "nonbinary",
            "appearance": {"hair": "braids", "eyes": "violet", "hair_color": "silver"},
        })
        hero = build("Nyra", suggested["choices"], mode=suggested["mode"])
        self.assertIn("spellbook", hero)
        self.assertEqual(hero["visual"]["hair"], "braids")
        self.assertEqual(setup(FANTASY_PREMISE + " No tabletop rules.", catalog(), {"mode": "adventure"})["mode"],
                         "general")

    def test_family_and_everyday_profiles_offer_different_fields(self):
        suggested = setup(FAMILY_PREMISE, catalog())
        self.assertEqual((suggested["mode"], suggested["focus"], suggested["name"]), ("general", "family", "Min"))
        self.assertEqual(suggested["defaults"]["age"], 9)
        self.assertEqual(suggested["defaults"]["life_stage"], "child")
        self.assertTrue(any(field["label"] == "Family or caregivers" for field in suggested["fields"]))
        plain = setup("I wake up as a hologram in an empty waiting room.", catalog())
        self.assertEqual(plain["mode"], "general")
        self.assertNotIn("starting_resources", {field["id"] for field in plain["fields"]})
        case_notes = setup("Investigate the disappearance of a public transit map.", catalog())
        self.assertTrue(any(field["label"] == "Clues or contacts" for field in case_notes["fields"]))
        other_person = setup("I play a tutor with a 12-year-old piano student.", catalog())
        self.assertNotIn("age", other_person["defaults"])

    def test_qwen_advice_stays_inside_known_fields_and_premise_evidence(self):
        completion = MagicMock(return_value=json.dumps({
            "focus": "craft", "name": "Invented", "role": "cabinet restorer",
            "starting_resources": "Unmentioned resource", "hair_color": "silver",
        }))
        service = Campaigns(self.database, Narrator(local_completion=completion))
        pitch = "I am a cabinet restorer. Someone left a forgotten key in the drawer."
        advice = service.preview_story({"premise": pitch})["character_setup"]
        self.assertEqual((advice["focus"], advice["source"], advice["defaults"]["role"]), ("craft", "model", "cabinet restorer"))
        self.assertNotIn("name", advice)
        self.assertNotIn("starting_resources", advice["defaults"])
        self.assertNotIn("appearance", advice["choices"])
        completion.assert_called_once()
        self.assertIn(pitch, completion.call_args.args[1])
        completion.return_value = '{"mode":"general","focus":"other","tags":[]}'
        rejected = service.preview_story({"premise": pitch})["character_setup"]
        self.assertEqual(rejected["source"], "local")

    def test_invalid_character_fields_fail_before_saving(self):
        profiles = ({"age": True}, {"age": -3}, {"age": "9"}, {"role": 100}, {"life_stage": []},
                    {"profile_admin": True}, {"appearance": "https://example.invalid/portrait"})
        for profile in profiles:
            with self.subTest(profile=profile), self.assertRaises(RequestError):
                self.service.create({"premise": FAMILY_PREMISE, "character": {"profile": profile}})
        with self.assertRaises(RequestError):
            self.service.create({"premise": FAMILY_PREMISE, "character_focus": ["family"]})
        self.assertEqual(self.service.list()["campaigns"], [])

    def test_reviewed_profile_ages_reloads_and_restarts(self):
        trial = self.service.create({
            "hero": "Min", "premise": FAMILY_PREMISE, "character_focus": "family",
            "character": {"profile": {"age": 9, "life_stage": "adult", "ties": "Grandmother Elm", "goal": "Learn to bake"},
                          "appearance": {"hair_color": "silver"}},
        })
        self.assertEqual(trial["hero"]["visual"]["life_stage"], "child")
        self.assertEqual(trial["dashboard"]["heading"], "Family and life")
        self.assertNotIn("abilities", trial["hero"])
        still_nine = self.service.turn(trial["id"], {"version": 0, "request_id": "walk", "action": "I am now 18 steps away."})
        self.assertEqual(still_nine["hero"]["profile"]["age"], 9)
        older = self.service.turn(trial["id"], {"version": 1, "request_id": "years", "action": "Skip ahead by ten years."})
        self.assertEqual(older["hero"]["profile"]["age"], 19)
        self.assertEqual(older["hero"]["visual"]["life_stage"], "adult")
        self.assertIn("19 years old", older["turns"][-1]["narration"])
        service = Campaigns(self.database, Narrator())
        self.assertEqual(service.get(older["id"])["hero"], older["hero"])
        fresh = service.restart(older["slot"], {"campaign_id": older["id"], "version": older["version"]})
        self.assertEqual(fresh["hero"], trial["hero"])
        self.assertEqual(fresh["dashboard"], trial["dashboard"])

    def test_reviewed_family_and_age_reach_storyteller_after_reload(self):
        completion = MagicMock(return_value="A bakery's shutters rattle in the rain.")
        narrator = Narrator(local_completion=completion)
        service = Campaigns(self.database, narrator)
        campaign = service.create({"premise": FAMILY_PREMISE, "hero": "Min", "character_focus": "family",
                                   "character": {"profile": {"life_stage": "child", "ties": "Grandmother Elm"}}})
        opening = json.loads(completion.call_args.args[1].split("\n\n", 1)[0])
        self.assertEqual(opening["character_profile"], campaign["hero"]["profile"])
        service = Campaigns(self.database, narrator)
        changed = service.turn(campaign["id"], {"version": 0, "request_id": "grown", "action": "Skip ahead to adulthood."})
        context = json.loads(completion.call_args.args[1].split("\n\n", 1)[0])
        self.assertEqual(context["character_profile"], {"life_stage": "adult", "ties": "Grandmother Elm"})
        self.assertEqual(context["rules_result"], ["The player character's life stage is now adult."])
        self.assertEqual(changed["hero"]["visual"]["life_stage"], "adult")

    def test_adventure_narrator_receives_prepared_spells_and_gear_without_stats(self):
        completion = MagicMock(return_value="The moon slides behind the roofline.")
        service = Campaigns(self.database, Narrator(local_completion=completion))
        campaign = service.create({"premise": FANTASY_PREMISE, "hero": "Nyra", "character_mode": "adventure",
                                   "character": {"class": "wizard", "equipment": {"weapon": "bright-dagger"}}})
        opening = json.loads(completion.call_args.args[1].split("\n\n", 1)[0])
        self.assertIn("Ivory dueling knife", opening["equipped_gear"])
        self.assertEqual(opening["prepared_spells"], [entry["name"] for entry in campaign["hero"]["spellbook"]])
        self.assertNotIn("abilities", opening)
        service.turn(campaign["id"], {"version": 0, "request_id": "survey", "action": "I listen to the bells."})
        response = json.loads(completion.call_args.args[1].split("\n\n", 1)[0])
        self.assertEqual(response["equipped_gear"], opening["equipped_gear"])
        self.assertEqual(response["prepared_spells"], opening["prepared_spells"])


if __name__ == "__main__":
    unittest.main()
