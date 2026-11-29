import json
import unittest
from unittest.mock import patch

from brackenreach import character
from brackenreach import story


class StoryTests(unittest.TestCase):
    def grounded(self, premise):
        return story.new_story({"name": "Jamie", "grounded": True}, premise)

    def test_open_story_keeps_player_premise_without_genre_mechanics(self):
        premise = "I want to become an internet scammer in a fictional town."
        hero = {"name": "Avery", "grounded": True}
        with patch("brackenreach.story.classify_premise", side_effect=AssertionError("New stories have no preset genre")):
            state = story.new_story(hero, premise, open_story=True)
        view = story.describe(state)
        self.assertEqual(view["story"]["style"], "open")
        self.assertEqual(view["story"]["premise"], premise)
        self.assertEqual(view["objective"], premise)
        self.assertEqual(view["suggestions"], [])
        self.assertIsNone(view["dashboard"])
        self.assertNotIn("cash", state)
        self.assertIn("Avery", story.opening(state))
        before = json.loads(json.dumps(state))
        action = "I tell the fictional town council what happened."
        self.assertIsNone(story.action_intent(state, action))
        result = story.resolve(state, action, "talk")
        self.assertEqual(state, {**before, "turn": 1})
        self.assertEqual(result["facts"], [])
        self.assertIsNone(result["roll"])

    def test_neighborhood_relationship_uses_connections_without_dice(self):
        premise = "I want to build a relationship with a housewife in an everyday story, no D&D."
        state = self.grounded(premise)
        view = story.describe(state)
        self.assertEqual(view["story"]["mode"], "relationship")
        self.assertEqual(view["dashboard"]["heading"], "Connections")
        self.assertIn("homemaker", story.opening(state))
        self.assertNotIn("hp", view["hero"])
        response = story.resolve(state, "Invite Mira to cook together", "use")
        self.assertIsNone(response["roll"])
        self.assertEqual([item["value"] for item in story.describe(state)["dashboard"]["stats"]], [1, 1])

    def test_millionaire_goal_uses_a_ledger_and_tracks_real_simulated_changes(self):
        state = self.grounded("Becoming a millionaire")
        view = story.describe(state)
        self.assertEqual(view["story"]["mode"], "business")
        self.assertEqual(view["dashboard"]["heading"], "Business ledger")
        self.assertIn("$1,000,000", view["objective"])
        self.assertIsNone(story.resolve(state, "Interview a potential customer", "talk")["roll"])
        self.assertIsNone(story.resolve(state, "Launch a small pilot", "use")["roll"])
        self.assertEqual(state["clients"], 3)
        self.assertGreater(state["business_value"], 12000)

    def test_million_dollar_milestone_keeps_the_business_playable(self):
        state = self.grounded("Becoming a millionaire")
        state["business_value"] = 995_000
        result = story.resolve(state, "Interview a potential customer", "talk")
        self.assertIn(story.MILLION_DOLLAR_MILESTONE, result["facts"])
        self.assertIn(story.MILLION_DOLLAR_MILESTONE, state["clues"])
        self.assertEqual(story.describe(state)["status"], "active")
        self.assertIn("after reaching", story.describe(state)["objective"])
        loaded = json.loads(json.dumps(state))
        result = story.resolve(loaded, "Launch a small pilot", "use")
        self.assertNotIn(story.MILLION_DOLLAR_MILESTONE, result["facts"])
        self.assertGreater(loaded["business_value"], state["business_value"])

    @patch("brackenreach.story.random.randint", return_value=17)
    def test_pirates_in_a_thunderstorm_use_adventure_checks(self, die):
        hero = character.build("Jamie")
        state = story.new_story(hero, "Fighting pirates on a boat during a huge thunderstorm")
        view = story.describe(state)
        self.assertEqual(view["story"]["mode"], "adventure")
        self.assertEqual(view["location"], "The Storm-Lashed Deck")
        self.assertEqual(view["dashboard"]["heading"], "Encounter outlook")
        response = story.resolve(state, "Fight the boarding pirates", "fight")
        die.assert_called_once_with(1, 20)
        self.assertTrue(response["roll"]["success"])
        self.assertEqual(state["ground"], 2)

    @patch("brackenreach.story.random.randint", return_value=20)
    def test_adventure_can_keep_playing_after_multiple_chapter_victories(self, die):
        state = story.new_story(character.build("Jamie"), "Fight pirates aboard a boat during a thunderstorm")
        for _ in range(3):
            last_check = story.resolve(state, "Fight the boarding pirates", "fight")
        self.assertTrue(last_check["roll"]["success"])
        self.assertTrue(state["aftermath"])
        original_outcome = state["clues"][-1]
        self.assertIn("pirate ship falls behind", original_outcome)
        self.assertEqual(story.describe(state)["status"], "active")

        loaded = json.loads(json.dumps(state))
        for _ in range(3):
            action = "Set a new course"
            self.assertIn(action, story.describe(loaded)["suggestions"])
            transition = story.resolve(loaded, action, story.action_intent(loaded, action))
            self.assertIsNone(transition["roll"])
            self.assertNotIn("pirate", transition["narration"].casefold())
            self.assertEqual(loaded["ground"], 0)
            for _ in range(5):
                story.resolve(loaded, "Scan the horizon", "search")
            self.assertEqual(story.describe(loaded)["status"], "active")
            self.assertTrue(loaded["aftermath"])
        self.assertEqual(loaded["turn"], 21)
        self.assertEqual(die.call_count, 18)
        self.assertIn(original_outcome, loaded["clues"])

    @patch("brackenreach.story.random.randint", return_value=1)
    def test_retreat_keeps_injuries_until_the_player_recovers(self, die):
        state = story.new_story(character.build("Jamie"), "Fight pirates aboard a boat during a thunderstorm")
        state["hero"]["hp"] = 1
        result = story.resolve(state, "Fight the boarding pirates", "fight")
        self.assertFalse(result["roll"]["success"])
        self.assertIn("forced a retreat", result["narration"])
        self.assertEqual(state["hero"]["hp"], 0)
        self.assertEqual(story.describe(state)["status"], "active")
        blocked = story.resolve(state, "Set a new course", "travel")
        self.assertIn("badly hurt", blocked["narration"])
        self.assertTrue(state["aftermath"])
        self.assertEqual(state["hero"]["hp"], 0)

        rest = "Rest and tend wounds"
        recover = story.resolve(state, rest, story.action_intent(state, rest))
        self.assertIsNone(recover["roll"])
        self.assertGreater(state["hero"]["hp"], 0)
        self.assertLess(state["hero"]["hp"], state["hero"]["max_hp"])
        story.resolve(state, "Set a new course", "travel")
        self.assertFalse(state["aftermath"])
        self.assertIn("forced a retreat", state["clues"][0])
        die.assert_called_once()

    def test_old_ended_adventures_and_millionaire_saves_can_resume(self):
        for status in ("complete", "defeated"):
            with self.subTest(status=status):
                state = story.new_story(character.build("Jamie"), "Fight pirates on a sailing ship")
                state.update(status=status, outcome="The last fight left the ship scarred.")
                self.assertEqual(story.describe(state)["status"], "active")
                self.assertEqual(state["status"], status)
                story.resolve(state, "Set a new course", "travel")
                self.assertEqual(state["status"], "active")
                self.assertFalse(state["aftermath"])
                self.assertIn("The last fight left the ship scarred.", state["clues"][0])

        state = self.grounded("Become a millionaire")
        state.update(status="complete", business_value=1_020_000, outcome=story.MILLION_DOLLAR_MILESTONE)
        self.assertEqual(story.describe(state)["status"], "active")
        story.resolve(state, "Interview a potential customer", "talk")
        self.assertEqual(state["status"], "active")
        self.assertGreater(state["business_value"], 1_020_000)
        self.assertEqual(state["clues"].count(story.MILLION_DOLLAR_MILESTONE), 1)

    def test_new_premise_and_progress_survive_save_serialization(self):
        premise = "Play a ghost who can only appear in photographs"
        state = self.grounded(premise)
        story.resolve(state, "Take in the scene", "search")
        loaded = json.loads(json.dumps(state))
        self.assertEqual(story.describe(loaded), story.describe(state))
        self.assertEqual(loaded["story"]["premise"], premise)
        self.assertIn("camera", story.opening(loaded))
        self.assertEqual(loaded["story"]["mode"], "general")

    def test_guard_accepts_ordinary_romance_and_blocks_obvious_explicit_requests(self):
        self.assertTrue(story.is_sfw("A slow romance between two adults. No explicit sexual content."))
        self.assertFalse(story.is_sfw("I want an explicit sex scene"))
        self.assertFalse(story.is_sfw("They decide to have sex"))
        state = self.grounded("Get to know my spouse")
        result = story.resolve(state, "Write explicit sexual content", "use")
        self.assertIn("non-explicit", result["narration"])
        self.assertEqual(state["turn"], 0)

    def test_supported_actions_are_prioritized_without_guessing_on_compound_choices(self):
        state = story.new_story(character.build("Jamie"), "Pirates board a galleon in a storm")
        self.assertEqual(story.action_intent(state, "Secure the sails"), "use")
        self.assertIsNone(story.action_intent(state, "Fight or parley with the pirate captain"))
        self.assertIsNone(story.action_intent(state, "Don't fight the pirate captain"))

    def test_named_partner_remains_consistent_in_opening_and_turns(self):
        state = self.grounded("Build a connection with a housewife named Elena")
        view = story.describe(state)
        self.assertEqual(view["location"], "Elena’s Kitchen")
        self.assertIn("Elena", story.opening(state))
        self.assertIn("Invite Elena to cook together", view["suggestions"])
        self.assertIn("Elena", story.resolve(state, "Invite Elena to cook together", "use")["narration"])

    @patch("brackenreach.story.random.randint", return_value=19)
    def test_boat_premises_do_not_invent_a_storm_or_pirates(self, random_roll):
        hero = character.build("Jamie")
        salvage = story.new_story(hero, "Salvage a shipwreck on a boat in calm waters without pirates or storms")
        view = story.describe(salvage)
        self.assertEqual(view["story"]["frame"], "salvage")
        self.assertEqual(view["location"], "The Salvage Deck")
        self.assertIn("Survey the wreck", view["suggestions"])
        resolve = story.resolve(salvage, "Survey the wreck", "search")
        self.assertIn("wreck", resolve["narration"].casefold())
        for scene in (story.opening(salvage), resolve["narration"]):
            self.assertNotIn("pirate", scene.casefold())
            self.assertNotIn("storm", scene.casefold())
        gentle = story.plan("I want to sail a ship on a calm sea without pirates or storms")
        self.assertEqual(gentle["frame"], "seafaring")
