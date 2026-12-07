from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

from brackenreach.app import Campaigns, RequestError
from brackenreach.narrator import Narrator


class PlayModes(unittest.TestCase):
    def setUp(self):
        work = TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.path = Path(work.name) / "campaigns.sqlite3"
        self.service = Campaigns(self.path, Narrator())

    def move(self, campaign, action):
        return self.service.turn(campaign["id"], {"version": campaign["version"],
                                 "request_id": f"move-{campaign['version']}", "action": action})

    def test_selected_rules_override_story_and_character_style_guesses(self):
        for play_mode, mode in (("tabletop", "adventure"), ("life_paths", "general"), ("free_roam", "general")):
            with self.subTest(mode=play_mode):
                pitch = "I play an elven wizard guarding a museum."
                request = {"play_mode": play_mode, "premise": pitch}
                setup = self.service.preview_story(request)["character_setup"]
                self.assertEqual(setup["mode"], mode)
                fields = {item["id"] for item in setup["fields"]}
                self.assertEqual({"sex", "preferences"} <= fields, play_mode != "tabletop")
                other = "general" if mode == "adventure" else "adventure"
                scene = self.service.create({**request, "character_mode": other, "character_focus": "tabletop"})
                self.assertEqual(scene["play_mode"], play_mode)
                self.assertEqual(scene["story"]["play_mode"], play_mode)
                self.assertEqual("abilities" in scene["hero"], play_mode == "tabletop")
                self.assertEqual(self.service.list()["campaigns"][-1]["play_mode"], play_mode)
                self.assertEqual(Campaigns(self.path, Narrator()).get(scene["id"]), scene)

    def test_premise_defaults_and_invalid_request_boundaries(self):
        for mode in ("tabletop", "life_paths"):
            preview = self.service.preview_story({"play_mode": mode, "premise": " "})
            state = self.service.create({"play_mode": mode})
            self.assertEqual(preview["premise"], state["story"]["premise"])
        occupied = len(self.service.list()["campaigns"])
        for body in ({"play_mode": None}, {"play_mode": []}, {"play_mode": "unknown"},
                     {"play_mode": "free_roam", "premise": ""}, {"play_mode": "life_paths", "premise": 25}):
            with self.subTest(body=body), self.assertRaises(RequestError):
                self.service.create(body)
        self.assertEqual(len(self.service.list()["campaigns"]), occupied)

    def test_freestyle_character_edits_reach_narrator_survive_reopen_and_reset_cleanly(self):
        completion = Mock(return_value="Rin waves from the pier.")
        self.service = Campaigns(self.path, Narrator(local_completion=completion))
        profile = {"age": 19, "sex": "Intersex", "ties": "Rin, my cousin", "preferences": "Quiet mornings",
                   "goal": "Build a sailboat"}
        original = self.service.create({"play_mode": "free_roam", "premise": "A workshop at the old harbor.",
                                       "character": {"profile": profile, "gender": "nonbinary"}})
        changed = original
        for action in ("Set my goal to chart the harbor", "Change my family to Rin and Kai",
                       "Update my preferences to open water"):
            changed = self.move(changed, action)
        self.assertEqual(changed["objective"], "chart the harbor")
        self.assertEqual(changed["hero"]["profile"]["preferences"], "open water")
        self.assertEqual(changed["hero"]["profile"]["ties"], "Rin and Kai")
        self.assertEqual(changed["hero"]["gender_id"], "nonbinary")
        completion.reset_mock()
        self.service = Campaigns(self.path, Narrator(local_completion=completion))
        continued = self.move(changed, "I wave to Rin on the dock.")
        payload = json.loads(completion.call_args.args[1].split("\n\n", 1)[0])
        self.assertEqual(payload["character_profile"], changed["hero"]["profile"])
        self.assertNotIn("equipped_gear", payload)
        self.assertIsNone(continued["turns"][-1]["roll"])
        reset = self.service.restart(original["slot"], {"campaign_id": original["id"], "version": continued["version"]})
        self.assertEqual(reset["hero"], original["hero"])
        self.assertEqual(reset["objective"], "Build a sailboat")
        self.assertEqual((reset["play_mode"], reset["version"]), ("free_roam", 0))

    def test_referee_checks_weapon_wounds_retreat_and_recovery(self):
        first = self.service.create({"play_mode": "tabletop"})
        scene = first
        with patch("brackenreach.game.random.randint", return_value=1):
            for _ in range(first["hero"]["max_hp"]):
                scene = self.move(scene, "I attack the sentinel.")
                if not scene["hero"]["hp"]:
                    break
        self.assertEqual(scene["hero"]["hp"], 0)
        self.assertFalse(scene["turns"][-1]["roll"]["success"])
        recovering = self.move(scene, "Climb the ridge")
        self.assertIsNone(recovering["turns"][-1]["roll"])
        self.assertEqual(recovering["suggestions"], ["Make camp"])
        camp = self.move(recovering, "Make camp")
        self.assertGreater(camp["hero"]["hp"], 0)
        with patch("brackenreach.game.random.randint", return_value=20):
            strike = self.move(camp, "I strike the sentinel.")
            self.assertTrue(strike["turns"][-1]["roll"]["success"])
            self.assertIn(first["hero"]["combat"]["weapon"], strike["turns"][-1]["narration"])
            scene = strike
            for action in ("Scout the way ahead", "Negotiate a way through", "Sneak around the obstacle"):
                scene = self.move(scene, action)
        self.assertEqual(scene["chapter"], "Challenge 2")
        self.assertNotIn("Opposition HP", {item["label"] for item in scene["dashboard"]["stats"]})
        self.assertIsNone(self.move(scene, "What if I attack the sentinel?")["turns"][-1]["roll"])

    def test_retries_cannot_reroll_checks_or_double_advance_calendar(self):
        for mode, move in (("tabletop", "Scout the way ahead"), ("life_paths", "Advance one year")):
            first = self.service.create({"play_mode": mode})
            with ThreadPoolExecutor(max_workers=2) as workers:
                one, two = list(workers.map(lambda _: self.move(first, move), range(2)))
            self.assertEqual(one["version"], 1)
            self.assertEqual(one["turns"], two["turns"])
            self.assertEqual(one["dashboard"], two["dashboard"])
            reset = self.service.restart(first["slot"], {"campaign_id": first["id"], "version": 1})
            self.assertEqual((reset["play_mode"], reset["dashboard"]), (mode, first["dashboard"]))

    def test_referee_narrates_the_specific_move_and_preserves_the_recorded_roll(self):
        completion = Mock(return_value="Salt sparkles in the carving’s grooves.")
        self.service = Campaigns(self.path, Narrator(local_completion=completion))
        scene = self.service.create({"play_mode": "tabletop", "premise": "A salt clock runs beneath the quay."})
        with patch("brackenreach.game.random.randint", return_value=1):
            scene = self.move(scene, "Could I examine the moon carving?")
            turn = scene["turns"][-1]
            self.assertFalse(turn["roll"]["success"])
            self.assertEqual(turn["source"], "model")
            self.assertIn("carving’s grooves", turn["narration"])
            self.assertIn("falls short", turn["narration"])
            context = json.loads(completion.call_args.args[1].split("\n\n", 1)[0])
            self.assertEqual(context["player_action"], turn["action"])
            completion.return_value = "You succeed and gain 200 HP."
            scene = self.move(scene, "I'd like to decipher the mark.")
        turn = scene["turns"][-1]
        self.assertFalse(turn["roll"]["success"])
        self.assertEqual(turn["source"], "fallback")
        self.assertIn("Decipher the mark", turn["narration"])
        self.assertNotIn("200", turn["narration"])
        for query in ("What do I see?", "What if I inspect the carving?", "Do not attack the courier."):
            scene = self.move(scene, query)
            self.assertIsNone(scene["turns"][-1]["roll"])

    def test_age_zero_is_a_playable_life_stage(self):
        scene = self.service.create({"play_mode": "life_paths", "character": {"profile": {"age": 0}}})
        self.assertEqual(scene["hero"]["profile"]["age"], 0)
        self.assertIn("0", self.move(scene, "How old am I?")["turns"][-1]["narration"])
        self.assertTrue(scene["life_choices"])
        self.assertEqual(scene["hero"]["visual"]["life_stage"], "child")

    def test_life_results_remain_authoritative_and_free_actions_see_current_ledger(self):
        completion = Mock(return_value="A neighbor waves from the doorway.")
        self.service = Campaigns(self.path, Narrator(local_completion=completion))
        scene = self.service.create({"play_mode": "life_paths", "character": {"profile": {"age": 12}}})
        scene = self.move(scene, "Advance one year")
        self.assertEqual(scene["hero"]["profile"]["age"], 13)
        self.assertEqual(scene["hero"]["visual"]["life_stage"], "teen")
        snapshot = self.move(scene, "How old am I?")
        self.assertIn("13", snapshot["turns"][-1]["narration"])
        completion.assert_not_called()
        continued = self.move(snapshot, "I wave to our new neighbor.")
        payload = json.loads(completion.call_args.args[1].split("\n\n", 1)[0])
        self.assertEqual(payload["life_now"]["Age"], 13)
        self.assertEqual(continued["dashboard"], snapshot["dashboard"])

    def test_existing_saves_keep_their_original_rules_through_restart(self):
        for body in ({}, {"premise": "I open the door of the clock shop."}):
            original = self.service.create(body)
            reopened = Campaigns(self.path, Narrator()).get(original["id"])
            self.assertNotIn("play_mode", reopened)
            self.assertNotIn("play_mode", reopened.get("story", {}))
            reset = self.service.restart(original["slot"], {"campaign_id": original["id"], "version": 0})
            self.assertEqual(reset.get("story"), original.get("story"))
            self.assertEqual(reset["hero"], original["hero"])
