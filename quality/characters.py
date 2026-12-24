import json
import unittest

from brackenreach.character import build, catalog


class CharacterTests(unittest.TestCase):
    def test_tabletop_ancestry_families_and_initial_appearance(self):
        from brackenreach.character_profile import _pick
        choices = catalog()
        by_id = {r["id"]: r for r in choices["races"]}
        self.assertEqual(len(by_id), len(choices["races"]))
        core = {r["id"] for r in by_id.values() if r["category"] == "Core" and r["id"] == r["origin"]}
        self.assertEqual(core, {"human", "elf", "dwarf", "gnome", "dragonborn", "tiefling", "half-orc",
                                "half-elf", "drow", "halfling", "githyanki", "aasimar", "orc", "goliath"})
        for key, race in by_id.items():
            with self.subTest(race=key):
                origin = race["origin"]
                self.assertEqual(by_id[origin]["origin"], origin)
                self.assertEqual(_pick("a " + race["name"].replace("-", " ") + " scout", choices["races"]), key)
                self.assertIn(race["starting_appearance"]["hair"], {"cropped", "bald"})
                self.assertEqual(race["stats"], by_id[origin]["stats"])
                for name, value in race["starting_appearance"].items():
                    self.assertIn(value, {o["id"] for o in choices["appearance"][name]})

    def test_every_class_subclass_and_race_produces_a_serializable_hero(self):
        choices = catalog()
        for race in choices["races"]:
            for role in choices["classes"]:
                profiles = []
                sigils = set()
                for subclass in role["subclasses"]:
                    hero = build("North", {"race": race["id"], "class": role["id"], "subclass": subclass["id"]})
                    self.assertEqual(json.loads(json.dumps(hero)), hero)
                    self.assertEqual(hero["visual"]["race"], race["id"])
                    self.assertEqual(hero["visual"]["class"], role["id"])
                    self.assertEqual(hero["visual"]["subclass"], subclass["id"])
                    sigils.add(hero["visual"]["sigil"])
                    self.assertEqual(hero["hp"], hero["max_hp"])
                    self.assertGreater(hero["hp"], 0)
                    self.assertEqual(set(hero["equipment"]), set(choices["equipment"]))
                    profiles.append((hero["abilities"], hero["hp"], hero["combat"]))
                self.assertEqual(len(profiles), len({json.dumps(profile, sort_keys=True) for profile in profiles}))
                self.assertEqual(len(sigils), len(role["subclasses"]))

    def test_partial_choices_inherit_class_and_race_defaults(self):
        hero = build("North", {"race": "dragonborn", "class": "wizard", "appearance": {"eyes": "blue"}})
        self.assertEqual(hero["subclass"], "Runewright")
        self.assertEqual(hero["equipment"]["weapon"]["id"], "ash-staff")
        self.assertEqual(hero["visual"]["skin"], "crimson")
        self.assertEqual(hero["visual"]["eyes"], "blue")

    def test_equipment_changes_stats_combat_and_appearance(self):
        swift = build("North", {"subclass": "duelist", "equipment": {"weapon": "reed-rapier", "armor": "reed-leather"}})
        armored = build("North", {"equipment": {"armor": "council-plate", "weapon": "woodaxe", "head": "iron-helm"}})
        self.assertEqual(swift["combat"]["ability"], "Agility")
        self.assertEqual(armored["combat"]["ability"], "Might")
        self.assertGreater(swift["abilities"]["Agility"], armored["abilities"]["Agility"])
        self.assertGreater(armored["combat"]["protection"], swift["combat"]["protection"])
        self.assertGreater(armored["combat"]["damage"], swift["combat"]["damage"])
        self.assertNotEqual(armored["equipment"]["armor"]["look"], swift["equipment"]["armor"]["look"])
        self.assertIn("Iron helm", armored["inventory"])

    def test_malformed_and_incompatible_choices_are_rejected(self):
        invalid = [
            [], {"class": "wizard", "subclass": "vanguard"}, {"class": ["wizard"]},
            {"equipment": {"weapon": "riveted-mail"}}, {"equipment": {"tool": "tide-tome"}},
            {"appearance": {"face": "missing"}}, {"max_hp": 9000}, {"appearance": None},
        ]
        for choices in invalid:
            with self.subTest(choices=choices), self.assertRaises(ValueError):
                build("North", choices)

    def test_public_data_cannot_modify_subsequent_builds(self):
        options = catalog()
        options["defaults"]["equipment"]["weapon"] = "ash-staff"
        hero = build("North")
        hero["equipment"]["weapon"]["name"] = "Changed"
        self.assertEqual(build("North")["equipment"]["weapon"]["name"], "Iron short sword")

    def test_all_ancestries_offer_each_gender_without_changing_character_rules(self):
        options = catalog()
        self.assertEqual([gender["name"] for gender in options["genders"]], ["Male", "Female", "Non-binary"])
        for race in options["races"]:
            original = build("North", {"race": race["id"], "class": "ranger"})
            self.assertNotIn("gender", original["visual"])
            for gender in options["genders"]:
                with self.subTest(race=race["id"], gender=gender["id"]):
                    hero = build("North", {"race": race["id"], "class": "ranger", "gender": gender["id"]})
                    self.assertEqual(json.loads(json.dumps(hero)), hero)
                    self.assertEqual(hero.pop("gender"), gender["name"])
                    self.assertEqual(hero.pop("gender_id"), gender["id"])
                    self.assertEqual(hero["visual"].pop("gender"), gender["id"])
                    self.assertEqual(hero, original)

    def test_grounded_story_characters_have_identity_without_fantasy_rules(self):
        for mode in ("relationship", "business", "general"):
            with self.subTest(mode=mode):
                hero = build("Alex Morgan", {"gender": "nonbinary"}, mode=mode)
                self.assertEqual(hero["name"], "Alex Morgan")
                self.assertTrue(hero["grounded"])
                self.assertEqual(hero["visual"], {"race": "human", "gender": "nonbinary"})
                self.assertEqual(hero["gender"], "Non-binary")
                self.assertTrue({"race", "class", "hp", "equipment", "abilities"}.isdisjoint(hero))
                with self.assertRaises(ValueError):
                    build("Alex Morgan", {"class": "wizard"}, mode=mode)

    def test_gender_and_mode_names_are_validated(self):
        for value in ("inferred", "", [], True):
            with self.subTest(value=value), self.assertRaises(ValueError):
                build("North", {"gender": value})
        with self.assertRaises(ValueError):
            build("North", mode="unknown")
