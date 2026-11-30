import unittest

from brackenreach.game import describe, new_game
from brackenreach.learner import classify


class LearnerTests(unittest.TestCase):
    def test_natural_phrasing_across_primary_intents(self):
        actions = {
            "I'd like to ask the guard why he's here": "talk",
            "Can I quietly creep around the back of the tollhouse?": "sneak",
            "Look under the overturned crate": "search",
            "I swing my blade at the warden": "fight",
            "I'm barging through the door": "travel",
            "I’m opening the lock": "use",
            "I take a short rest next to the fire": "rest",
            "Look the warden straight in the eye and tell him I know what he did": "talk",
        }
        for action, intent in actions.items():
            with self.subTest(action=action):
                result = classify(action)
                self.assertEqual(result["intent"], intent)
                self.assertFalse(result["needs_clarification"])

    def test_unknown_actions_abstain(self):
        result = classify("Tapdance onto the ferry")
        self.assertEqual(result["intent"], "other")
        self.assertLess(result["confidence"], 0.32)
        self.assertTrue(result["needs_clarification"])

    def test_clear_authored_actions_do_not_pause_play(self):
        state = new_game("Test Wayfarer")
        for location in ("landing", "reedbank", "tollhouse"):
            state["location"] = location
            for action in describe(state)["suggestions"]:
                with self.subTest(action=action):
                    self.assertFalse(classify(action)["needs_clarification"])

    def test_two_actions_offer_both_choices_before_the_game_moves(self):
        for action, first, second in (
            ("I search the ferry and talk to Mara", "search", "talk"),
            ("I sneak up on the warden and stab him", "sneak", "fight"),
            ("I open the door or swing my sword", "use", "fight"),
            ("Ask Mara, then look for tracks", "talk", "search"),
            ("Run upstairs and grab the ledger", "travel", "use"),
        ):
            with self.subTest(action=action):
                result = classify(action)
                self.assertTrue(result["needs_clarification"])
                self.assertEqual((result["intent"], result["alternate"]), (first, second))

    def test_dialogue_and_compound_objects_stay_single_actions(self):
        for action, intent in (
            ('I tell Mara "stay and fight"', "talk"),
            ("I inspect every barrel and rope by the gate", "search"),
            ("I greet the guard and tell him the truth", "talk"),
        ):
            with self.subTest(action=action):
                result = classify(action)
                self.assertEqual(result["intent"], intent)
                self.assertFalse(result["needs_clarification"])

    def test_generic_shared_word_does_not_trigger_an_unrelated_move(self):
        result = classify("Make coffee")
        self.assertEqual(result["intent"], "other")
        self.assertIsNone(result["alternate"])
        self.assertTrue(result["needs_clarification"])

    def test_negated_action_abstains(self):
        for action in ("I don’t attack the guard", "I won't even think about attacking the guard"):
            with self.subTest(action=action):
                result = classify(action)
                self.assertEqual(result["intent"], "other")
                self.assertIsNone(result["alternate"])
                self.assertTrue(result["needs_clarification"])

    def test_correction_generalizes_to_unseen_wording(self):
        novel_action = "I parley to stall for time"
        self.assertEqual(classify(novel_action)["intent"], "other")
        correction = [("I parley with Rusk about the missing ferry", "talk")]
        result = classify(novel_action, correction)
        self.assertEqual(result["intent"], "talk")
        self.assertGreater(result["confidence"], 0.6)
        self.assertFalse(result["needs_clarification"])
        self.assertEqual(classify("I inspect the brazier", correction)["intent"], "search")

    def test_refused_choices_do_not_mask_the_move_after_them(self):
        for action, intent in (
            ("Instead of fighting I hide under the steps.", "sneak"),
            ("Without a word I open the latch.", "use"),
            ("I don't open the packet and I ask Mira about it.", "talk"),
            ("I refuse to fight and I sneak past the guard.", "sneak"),
            ("I do not fight, just ask what happened.", "talk"),
            ("I'd rather look at the ledger than attack.", "search"),
        ):
            with self.subTest(action=action):
                result = classify(action)
                self.assertEqual(result["intent"], intent)
                self.assertFalse(result["needs_clarification"])

    def test_ambiguous_negation_still_abstains(self):
        for action in ("I don't look in the box or open the door.", "I don't fight and run."):
            with self.subTest(action=action):
                self.assertEqual(classify(action)["intent"], "other")

    def test_learning_uses_the_affirmed_clause_in_a_corrected_example(self):
        corrections = [("Without drawing a blade I parley with Rusk about the missing ferry.", "talk")]
        self.assertEqual(classify("I parley about river safety.", corrections)["intent"], "talk")
        result = classify("Without drawing a blade I slip past the guard.", corrections)
        self.assertEqual(result["intent"], "sneak")
        self.assertFalse(result["needs_clarification"])

    def test_correction_generalization_does_not_override_a_different_clear_action(self):
        corrections = [("I parley with Rusk about the missing ferry", "talk"),
                       ("I parley with Mara about the ferry", "talk")]
        unrelated = classify("I flee to Rusk about the missing ferry", corrections)
        self.assertEqual(unrelated["intent"], "travel")
        self.assertFalse(unrelated["needs_clarification"])
        novel = classify("I parley about river safety", corrections)
        self.assertEqual(novel["intent"], "talk")
        self.assertFalse(novel["needs_clarification"])

    def test_latest_matching_correction_takes_precedence(self):
        corrections = [("Open the lock", "search"), ("  OPEN   the lock ", "use")]
        self.assertEqual(classify("open THE lock", corrections)["intent"], "use")


if __name__ == "__main__":
    unittest.main()
