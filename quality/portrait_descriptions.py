import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock

from brackenreach.app import Campaigns, RequestError
from brackenreach.character import APPEARANCE, build
from brackenreach.narrator import Narrator
from brackenreach.portrait_description import DESCRIPTION_LIMIT, interpret


class PortraitDescriptionTests(unittest.TestCase):
    def setUp(self):
        work = TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.database = Path(work.name) / "campaigns.sqlite3"
        self.service = Campaigns(self.database, Narrator())

    def test_one_description_changes_independent_visual_layers(self):
        preview = self.service.preview_appearance({"description": (
            "Lavender skin, silver curls, red eyes, freckles, broad shoulders, "
            "round glasses, tailored suit, and a burgundy coat."
        )})
        self.assertEqual(preview["appearance"], {
            "skin": "plum", "hair": "curly", "hair_color": "silver", "eyes": "red", "face_detail": "freckles",
            "build": "broad", "adornment": "spectacles", "style": "formal", "clothing_color": "burgundy",
        })
        self.assertEqual(preview["unresolved"], [])
        self.assertEqual(preview["source"], "local")
        self.assertTrue(all(item["evidence"] in preview["description"] for item in preview["matched"]))
        jacket = interpret("I wear a cream formal jacket.", APPEARANCE)
        self.assertEqual(jacket["appearance"], {"style": "formal", "clothing_color": "cream"})
        self.assertEqual(jacket["unresolved"], [])

    def test_changes_respect_the_person_and_nearest_feature(self):
        preview = interpret("My companion has red hair and green eyes. I wear a violet coat. Her tattoo is blue. "
                            "My character has silver hair and white eyes.", APPEARANCE)
        self.assertEqual(preview["appearance"], {"clothing_color": "violet", "hair_color": "silver", "eyes": "white"})
        self.assertTrue(preview["unresolved"])

    def test_explicit_removal_and_choices_are_safe_to_preview(self):
        preview = interpret("Remove the freckles. No spectacles. Leave the shoulders unchanged. "
                            "They have either blue eyes or green eyes. Her red hair is now white.", APPEARANCE)
        self.assertEqual(preview["appearance"], {"face_detail": "none", "adornment": "none", "hair_color": "white"})
        self.assertTrue(any("either" in fragment for fragment in preview["unresolved"]))
        undecided = interpret("Maybe green eyes or blue eyes, and a clockwork tail.", APPEARANCE)
        self.assertNotIn("eyes", undecided["appearance"])
        self.assertTrue(any("clockwork tail" in fragment for fragment in undecided["unresolved"]))
        self.assertEqual(interpret("No hair. Not black eyes.", APPEARANCE)["appearance"], {"hair": "bald"})

    def test_resolves_only_the_rendered_mismatched_eye_pair(self):
        self.assertEqual(interpret("One amber eye and one blue eye.", APPEARANCE)["appearance"], {"eyes": "mismatched"})
        self.assertEqual(interpret("Amber and blue eyes.", APPEARANCE)["appearance"], {"eyes": "mismatched"})
        preview = interpret("One amber eye and one green eye.", APPEARANCE)
        self.assertNotIn("eyes", preview["appearance"])
        self.assertTrue(preview["unresolved"])

    def test_invalid_or_game_control_text_never_reaches_model(self):
        completion = Mock()
        service = Campaigns(self.database, Narrator(local_completion=completion))
        requests = [
            {"description": ""}, {"description": ["violet eyes"]}, {"description": "x" * (DESCRIPTION_LIMIT + 1)},
            {"description": "Violet eyes", "assist": "yes"},
            {"description": "Violet eyes https://example.invalid/a.jpg", "assist": True},
        ]
        for body in requests:
            with self.subTest(body=body), self.assertRaises(RequestError):
                service.preview_appearance(body)
        completion.assert_not_called()
        self.assertEqual(service.list()["campaigns"], [])

    def test_model_can_add_supported_evidence_and_cannot_replace_local_matches(self):
        completion = Mock(return_value=json.dumps({
            "skin": ["gold", 0], "eyes": ["red", 0], "hair_color": ["rose", 99],
            "adornment": ["not-an-option", 0], "not-a-field": ["not-a-preset", 0],
        }))
        service = Campaigns(self.database, Narrator(local_completion=completion))
        description = "Green eyes, skin looks like amber glaze, and a halo made of thistles."
        self.assertEqual(service.preview_appearance({"description": description})["appearance"], {"eyes": "green"})
        completion.assert_not_called()
        result = service.preview_appearance({"description": description, "assist": True})
        completion.assert_called_once()
        self.assertEqual(result["appearance"], {"eyes": "green", "skin": "gold"})
        self.assertEqual(result["source"], "model")
        self.assertTrue(any("halo" in fragment for fragment in result["unresolved"]))

    def test_seed_look_in_premise_and_save_manual_preview_changes(self):
        premise = "I play a lighthouse keeper with black hair and violet eyes."
        seed = self.service.preview_story({"premise": premise})["character_setup"]
        self.assertEqual(seed["choices"]["appearance"], {"hair_color": "night", "eyes": "violet"})
        description = "Copper hair and blue eyes with a thistle crown."
        translated = self.service.preview_appearance({"description": description})["appearance"]
        choices = {"appearance": {**translated, "eyes": "amber"}, "profile": {"appearance": description}}
        for mode in ("general", "adventure"):
            with self.subTest(mode=mode):
                hero = build("Noor", choices, mode=mode)
                self.assertEqual(hero["visual"]["eyes"], "amber")
                self.assertIn("Eyes: Amber", hero["visual_summary"])
                created = self.service.create({"hero": "Noor", "premise": premise, "character_mode": mode,
                                               "character": choices})
                reopened = Campaigns(self.database, Narrator()).get(created["id"])
                self.assertEqual(reopened["hero"]["visual"], hero["visual"])
                self.assertEqual(reopened["hero"]["profile"]["appearance"], description)

    def test_narration_receives_manually_reviewed_look_and_unpictured_flavor(self):
        completion = Mock(return_value="The keeper points to the lantern and asks for your help.")
        service = Campaigns(self.database, Narrator(local_completion=completion))
        description = "Violet eyes and a wreath of luminous moth wings."
        service.create({"hero": "Noor", "premise": "Keep a lighthouse", "character_mode": "general",
                        "character": {"appearance": {"eyes": "amber"}, "profile": {"appearance": description}}})
        context_json = completion.call_args.args[1].split("\n\n", 1)[0]
        context = json.loads(context_json)
        self.assertIn("Eyes: Amber", context["reviewed_portrait"])
        self.assertEqual(context["character_profile"]["appearance"], "wreath of luminous moth wings")
        self.assertNotIn("Violet eyes", context_json)
