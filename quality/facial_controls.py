"""Character creation, rendering and catalog boundaries for the face controls."""
import unittest

from brackenreach import character, portrait_description
from graphics.studio import visual_recipe


class SculptChecks(unittest.TestCase):
    def test_settings_round_trip(self):
        for mode in ('adventure', 'general'):
            for i in range(11):
                patch = dict.fromkeys(character.FACE_CONTROLS, f"step-{i}")
                hero = character.build("Hero", {"appearance": patch, "profile": {"age": 37}}, mode=mode)
                self.assertEqual(hero["profile"]["age"], 37)
                self.assertTrue(visual_recipe(hero)["visual"].items() >= patch.items())
                self.assertNotIn("expression", hero["visual"])

    def test_invalid_weights_rejected(self):
        for token in [False, 3, "step-11", "step--2", "step-06", "eye", None, {}, ["step-4"]]:
            with self.assertRaises(ValueError):
                character.build("Hero", {"appearance": {"jaw_width": token}})

    def test_description(self):
        patch = portrait_description.interpret(
            "A narrow jaw, high cheekbones, wide-set eyes, full lips, a high nasal bridge and weathered features",
            character.APPEARANCE)["appearance"]
        self.assertEqual(patch, {**dict.fromkeys(character.FACE_CONTROLS, "step-8"), "jaw_width": "step-2"})
