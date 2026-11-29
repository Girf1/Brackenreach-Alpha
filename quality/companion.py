from copy import deepcopy
import unittest

from brackenreach import coach
from brackenreach import game


class CoachTests(unittest.TestCase):
    def setUp(self):
        self.state = game.new_game("Rowan Vale")

    def test_answers_game_questions_and_redirects_other_topics(self):
        view = game.describe(self.state)
        hint = coach.answer(view, "  What should I do next?  ")
        self.assertTrue(hint["in_scope"])
        self.assertIn(hint["suggestions"][0], view["suggestions"])
        self.assertIn("Agility", coach.answer(view, "How does stealth work?")["answer"])
        for text in ("Suggest a résumé headline", "quest and tomorrow's weather", "banter " * 200):
            rejected = coach.answer(view, text)
            self.assertFalse(rejected["in_scope"])
            self.assertEqual(rejected["suggestions"], [])
            self.assertNotIn(text, rejected["answer"])

    def test_coach_only_reads_discovered_details(self):
        view = game.describe(self.state)
        view["future_secret"] = "A hidden revelation"
        previous = deepcopy(view)
        self.assertIn("haven’t recorded any clues", coach.answer(view, "What do we know?")["answer"])
        hint = coach.guide(view)
        hint["suggestions"].clear()
        self.assertEqual(view, previous)
        game.resolve(self.state, "Talk to Mara about Oren", "talk")
        summary = coach.answer(game.describe(self.state), "recap")
        self.assertIn("Mara saw", summary["answer"])
        self.assertNotIn(view["future_secret"], summary["answer"])

    def test_guidance_shifts_to_recovery_and_varies_dice_banter(self):
        self.state["location"] = "tollhouse"
        self.state["hero"]["hp"] = 2
        view = game.describe(self.state)
        turn = {"id": 7, "intent": "fight", "action": "An unrelated piece of text",
                "confidence": 0.95, "roll": {"die": 1, "success": False}}
        advice = coach.guide(view, turn)
        self.assertEqual(advice["suggestions"][0], "Travel back to the landing")
        self.assertIn("die", advice["banter"])
        self.assertNotIn(turn["action"], advice["banter"])
        self.assertNotEqual(advice["banter"], coach.guide(view, {**turn, "id": 8})["banter"])
        self.assertEqual(coach.guide(view, turn, tone="quiet"), {**advice, "banter": ""})

    def test_learned_clue_makes_stealth_hint_more_prominent(self):
        self.state["location"] = "reedbank"
        pre_clue = coach.guide(game.describe(self.state))
        game.resolve(self.state, "Search the towpath", "search")
        post_clue = coach.guide(game.describe(self.state))
        self.assertNotEqual(pre_clue["suggestions"][0], "Sneak along the reeds")
        self.assertEqual(post_clue["suggestions"][0], "Sneak along the reeds")

    def test_finished_quest_shows_no_playable_moves(self):
        self.state["status"] = "complete"
        view = game.describe(self.state)
        self.assertIn("Quest complete", coach.guide(view)["banter"])
        self.assertEqual(coach.answer(view, "hint")["suggestions"], [])
