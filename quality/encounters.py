import json
import unittest
from unittest.mock import patch

from brackenreach import character
from brackenreach import game


class TacticsTests(unittest.TestCase):
    def setUp(self):
        self.state = self.enter_tollhouse()

    def enter_tollhouse(self, hero=None):
        state = game.new_game("Test Wayfarer", hero)
        game.resolve(state, "Talk to Mara about Oren", "talk")
        game.resolve(state, "Travel to the reedbank", "travel")
        game.resolve(state, "Talk to the lantern guard", "talk")
        return state

    def start_fight(self, die=20):
        with patch("brackenreach.game.random.randint", return_value=die):
            return game.resolve(self.state, "Fight the warden", "fight")

    def do(self, action, *, die=20):
        intent = game.tactic_intent(self.state, action)
        self.assertIsNotNone(intent, action)
        with patch("brackenreach.game.random.randint", return_value=die):
            return game.resolve(self.state, action, intent)

    def test_recoil_creates_space_and_brace_sets_up_a_strike(self):
        self.assertFalse(game.exact_tactic(self.state, "Strike Warden Rusk"))
        self.start_fight()
        view = game.describe(self.state)
        combat = view["encounter"]
        self.assertEqual((combat["round"], combat["stamina"]), (2, 3))
        self.assertEqual((combat["hero_zone"], combat["foe_zone"]), ("cell", "desk"))
        self.assertNotIn("Strike Warden Rusk", view["suggestions"])
        self.assertEqual([move["action"] for move in combat["moves"]], view["suggestions"])
        for move in combat["moves"]:
            self.assertEqual(game.tactic_intent(self.state, move["action"]), move["intent"])
        out_of_range = game.resolve(self.state, "Attack with my sword", "fight")
        self.assertIsNone(out_of_range["roll"])
        self.assertIn("out of reach", out_of_range["narration"])
        self.assertEqual(game.describe(self.state)["encounter"], combat)

        self.do("Brace against Rusk")
        ready = game.describe(self.state)["encounter"]
        self.assertEqual((ready["round"], ready["foe_zone"]), (3, "cell"))
        self.assertTrue(ready["prepared"])
        self.assertFalse(game.exact_tactic(self.state, "Brace against Rusk"))
        game.resolve(self.state, "Brace against Rusk", "fight")
        self.assertEqual(game.describe(self.state)["encounter"], ready)
        self.state = json.loads(json.dumps(self.state))
        self.assertEqual(game.describe(self.state)["encounter"], ready)

        strike = self.do("Strike Warden Rusk", die=8)
        self.assertTrue(strike["roll"]["success"])
        self.assertEqual(strike["roll"]["bonus"], 2)
        self.assertEqual(strike["roll"]["modifier"], self.state["hero"]["abilities"]["Might"] + 2)
        self.assertIn(game.KEY, self.state["hero"]["inventory"])
        self.assertIsNone(game.describe(self.state)["encounter"])
        game.resolve(self.state, "Use the key to free Oren", "use")
        self.assertTrue(self.state["freed"])

    def test_cover_and_armor_mitigate_a_counter_and_the_bow_has_reach(self):
        hero = character.build("River Archer", {"equipment": {"weapon": "willow-bow", "armor": "riveted-mail"}})
        self.state = self.enter_tollhouse(hero)
        first = self.start_fight()
        self.assertEqual(first["roll"]["ability"], "Agility")
        opening = game.describe(self.state)["encounter"]
        self.assertEqual(opening["reach"], 2)
        self.assertTrue(game.exact_tactic(self.state, "Strike Warden Rusk"))
        self.assertFalse(game.exact_tactic(self.state, "Move to the doorway"))
        inaccessible = game.resolve(self.state, "Move to the doorway", "travel")
        self.assertIn("Move there first", inaccessible["narration"])
        self.assertEqual(game.describe(self.state)["encounter"], opening)

        move = self.do("Move behind the writing desk")
        self.assertIn("writing desk", move["narration"])
        self.assertEqual(game.describe(self.state)["encounter"]["hero_zone"], "desk")
        expected = max(0, max(1, 5 - hero["combat"]["protection"]) - 1)
        self.assertEqual(hero["hp"], hero["max_hp"] - expected)

    def test_retreat_resets_combat_and_parley_ends_it(self):
        self.start_fight(die=1)
        hp = self.state["hero"]["hp"]
        self.do("Retreat to the landing")
        self.assertEqual(self.state["location"], "landing")
        self.assertEqual(self.state["warden_stamina"], game.RUSK_STAMINA)
        self.assertTrue(self.state["warden_alerted"])
        self.assertEqual(self.state["hero"]["hp"], hp)
        self.assertIsNone(game.describe(self.state)["encounter"])
        game.resolve(self.state, "Travel to the reedbank", "travel")
        game.resolve(self.state, "Travel to the tollhouse", "travel")
        self.start_fight()
        self.do("Talk to Warden Rusk")
        self.assertIsNone(game.describe(self.state)["encounter"])
        self.assertIn(game.KEY, self.state["hero"]["inventory"])
        game.resolve(self.state, "Retreat to the landing", "travel")
        self.assertEqual(self.state["location"], "tollhouse")

    def test_typed_retreat_names_a_zone_without_leaving_the_fight(self):
        self.start_fight()
        game.resolve(self.state, "I retreat behind the desk", "travel")
        battle = game.describe(self.state)["encounter"]
        self.assertEqual(battle["hero_zone"], "desk")
        self.assertFalse(battle["prepared"])
        brace = game.resolve(self.state, "I raise my guard", "fight")
        self.assertIsNone(brace["roll"])
        self.assertTrue(game.describe(self.state)["encounter"]["prepared"])

    def test_defeat_clears_the_encounter(self):
        self.state["hero"]["hp"] = 1
        self.start_fight(die=1)
        view = game.describe(self.state)
        self.assertEqual(view["status"], "defeated")
        self.assertEqual(view["suggestions"], [])
        self.assertIsNone(view["encounter"])
        self.assertIsNone(game.tactic_intent(self.state, "Retreat to the landing"))

    def test_legacy_fight_stamina_survives_upgrade(self):
        self.state.pop("encounter")
        self.state["warden_stamina"] = 4
        self.assertIsNone(game.describe(self.state)["encounter"])
        self.start_fight()
        self.assertIn(game.KEY, self.state["hero"]["inventory"])
        self.assertIsNone(game.describe(self.state)["encounter"])
