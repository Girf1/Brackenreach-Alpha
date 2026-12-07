import copy
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from brackenreach import character_profile, life_paths as life
from brackenreach.app import Campaigns, RequestError
from brackenreach.narrator import Narrator


def new_life(**profile):
    return life.start({"hero": {"name": "Robin", "profile": profile, "visual": {"hair": "cropped"}},
                       "story": {"premise": "I run a print shop near the station.", "play_mode": "life_paths"},
                       "status": "active", "turn": 0, "clues": [], "outcome": None})


def choices(state):
    view = life.describe(state)
    return view["suggestions"] + [action for group in view["life_choices"] for action in group["actions"]]


class LifePaths(unittest.TestCase):
    def test_defaults_age_stage_appearance_and_resources(self):
        for stage, age in life.STAGE_AGES.items():
            with self.subTest(stage=stage):
                state = new_life(life_stage=stage)
                self.assertEqual(state["hero"]["profile"]["age"], age)
                self.assertEqual(state["hero"]["visual"], {"hair": "cropped", "life_stage": stage})
                self.assertIn(f"age {age}", life.opening(state))
        self.assertEqual(new_life()["hero"]["profile"]["age"], 18)
        for age in (0, 12, 13, 17, 18, 64, 65, 9999):
            state = new_life(age=age, life_stage="adult", starting_resources="$3,000 in savings and a bicycle")
            self.assertEqual(state["hero"]["profile"]["life_stage"], character_profile.stage_for_age(age))
            self.assertEqual(state["life_paths"]["savings"], 3000)
            life.resolve(state, life.YEAR)
            self.assertEqual(state["hero"]["profile"]["age"], age + 1)
        self.assertEqual(new_life(starting_resources="An uncle owes me $5,000")["life_paths"]["savings"], 0)

    def test_calendar_ownership_questions_and_freeform(self):
        state = new_life(age=15, ties="My sister Ivy")
        before = copy.deepcopy(state)
        for query in ("How old am I?", "How much money do I have?", "What are my options this year?"):
            self.assertTrue(life.resolve(state, query)["narration"])
        for text in ("Don't age up", "I could apply for work later", "Advance one year?",
                     "What happens if I take a shift?", "Ask Ada how her day was", "I want to rest or study"):
            self.assertIsNone(life.resolve(state, text))
        self.assertEqual(state, before)
        self.assertIn("My sister Ivy", life.resolve(state, "Who do I know?")["narration"])
        self.assertIn("16", life.resolve(state, life.APPLY)["narration"])
        self.assertIn("18", life.resolve(state, life.CAREGIVE)["narration"])
        self.assertEqual(state, before)

    def test_eligibility_opportunities_and_exhaustion(self):
        state = new_life(age=15)
        offer = life.describe(state)["suggestions"][0]
        life.resolve(state, offer)
        after = copy.deepcopy(state)
        self.assertIn("already", life.resolve(state, offer)["narration"])
        self.assertEqual(state, after)
        life.resolve(state, life.STUDY)
        life.resolve(state, life.REST)
        self.assertEqual(life.describe(state)["suggestions"], [life.YEAR])
        self.assertIn("full", life.resolve(state, life.CONNECT)["narration"])
        self.assertIsNone(life.resolve(state, "Inspect the lettering on the old press."))
        self.assertIn("paid shifts", life.resolve(state, life.YEAR)["narration"])
        self.assertIn(life.APPLY, choices(state))
        self.assertEqual(state["life_paths"]["commitments"], life.COMMITMENTS)

    def test_finances_career_training_and_retirement(self):
        state = new_life(age=64)
        data = state["life_paths"]
        life.resolve(state, "Apply for work as a sign painter.")
        self.assertEqual(data["job"], "sign painter")
        self.assertIn("65", life.resolve(state, life.RETIRE)["narration"])
        self.assertEqual(data["commitments"], 2)
        life.resolve(state, "work a shift")
        self.assertGreater(data["savings"], 0)
        self.assertIn("$250", life.resolve(state, life.COURSE)["narration"])
        self.assertEqual(data["commitments"], 1)
        life.resolve(state, "rest")
        earned = data["savings"]
        life.resolve(state, life.YEAR)
        self.assertGreater(data["savings"], earned)
        self.assertIn(life.COURSE, choices(state))
        balance = data["savings"]
        self.assertIn("Practical certificate", life.resolve(state, life.COURSE)["narration"])
        self.assertEqual(data["savings"], balance - 250)
        life.resolve(state, life.RETIRE)
        pension = data["pension"]
        self.assertGreater(pension, 0)
        self.assertEqual(data["job"], "")
        balance = data["savings"]
        life.resolve(state, life.YEAR)
        self.assertEqual(data["savings"], balance + pension)
        life.resolve(state, life.APPLY)
        life.resolve(state, life.RETIRE)
        self.assertEqual(data["pension"], pension)

    def test_chosen_contacts_and_dependents_persist_and_grow_up(self):
        state = new_life(age=23, starting_resources="$2,000")
        life.resolve(state, "Befriend Éloïse")
        life.resolve(state, "Spend time with ÉLOÏSE")
        life.resolve(state, life.CAREGIVE)
        saved = json.loads(json.dumps(state))
        self.assertEqual(saved, state)
        self.assertEqual(saved["life_paths"]["connections"]["éloïse"], {"name": "Éloïse", "visits": 2})
        self.assertIn("Éloïse", life.resolve(saved, "Who do I know?")["narration"])
        for _ in range(18):
            life.resolve(saved, life.YEAR)
        self.assertEqual(saved["life_paths"]["savings"], 2000 - 75 * 18)
        self.assertEqual(saved["life_paths"]["dependents_since"], [])
        life.resolve(saved, life.YEAR)
        self.assertEqual(saved["life_paths"]["savings"], 650)
        self.assertEqual(saved["life_paths"]["children"], 1)
        self.assertEqual(life.start(saved), saved)

    def test_partnership_requires_two_adults_and_mutual_familiarity(self):
        state = new_life(age=17, ties="Sister Ada")
        for action in (life.MEET, life.PARTNER, life.SEPARATE):
            self.assertNotIn(action, choices(state))
            self.assertIn("adulthood", life.resolve(state, action)["narration"])
        life.resolve(state, life.YEAR)
        self.assertIn(life.MEET, choices(state))
        self.assertNotIn(life.PARTNER, choices(state))
        life.resolve(state, "Befriend Sam from the neighborhood")
        life.resolve(state, life.MEET)
        peer = state["life_paths"]["neighbor"]
        self.assertIn("(2)", peer)
        self.assertIn("Sister Ada", life.resolve(state, "Who do I know?")["narration"])
        self.assertIn("three visits", life.resolve(state, life.PARTNER)["narration"])
        life.resolve(state, f"Spend time with {peer}")
        life.resolve(state, life.YEAR)
        life.resolve(state, f"Spend time with {peer}")
        self.assertIn(life.PARTNER, choices(state))
        self.assertIn("both choose", life.resolve(state, life.PARTNER)["narration"])
        state = json.loads(json.dumps(state))
        self.assertIn(peer, life.resolve(state, "Am I in a partnership?")["narration"])
        life.resolve(state, life.SEPARATE)
        self.assertFalse(state["life_paths"]["partnership"])
        self.assertIn(peer, life.resolve(state, "Who do I know?")["narration"])

    def test_housing_escrow_arrears_and_youth(self):
        child = new_life(age=15, starting_resources="$10,000")
        for action in (life.RENT, life.BUY):
            self.assertNotIn(action, choices(child))
            self.assertIn("18", life.resolve(child, action)["narration"])
        state = new_life(age=18, starting_resources="$300")
        self.assertIn("Review housing options", choices(state))
        self.assertNotIn(life.BUY, choices(state))
        self.assertIn("costs", life.resolve(state, life.BUY)["narration"])
        self.assertEqual(state["life_paths"]["commitments"], 3)
        life.resolve(state, life.RENT)
        life.resolve(state, life.YEAR)
        self.assertEqual(state["life_paths"]["housing_owed"], 120)
        self.assertEqual(state["life_paths"]["savings"], 0)
        life.resolve(state, life.MOVE)
        life.resolve(state, life.YEAR)
        self.assertEqual(state["life_paths"]["housing_owed"], 0)
        self.assertEqual(state["life_paths"]["savings"], 180)
        owned = new_life(age=24, starting_resources="$6,100")
        life.resolve(owned, life.RENT)
        self.assertIn(life.BUY, choices(owned))
        life.resolve(owned, life.BUY)
        self.assertEqual(owned["life_paths"]["savings"], 100)
        life.resolve(owned, life.YEAR)
        self.assertEqual(owned["life_paths"]["savings"], 60)
        life.resolve(owned, life.SELL)
        self.assertEqual(owned["life_paths"]["savings"], 6060)

    def test_promotion_and_later_life_commitment(self):
        state = new_life(age=60, starting_resources="$700")
        life.resolve(state, "Apply for work as a printer")
        self.assertNotIn(life.PROMOTE, choices(state))
        life.resolve(state, life.COURSE)
        life.resolve(state, life.SHIFT)
        life.resolve(state, life.YEAR)
        life.resolve(state, life.SHIFT)
        life.resolve(state, life.SHIFT)
        self.assertIn(life.PROMOTE, choices(state))
        life.resolve(state, life.PROMOTE)
        self.assertIn("Senior printer", life.resolve(state, "What is my job?")["narration"])
        life.resolve(state, life.YEAR)
        life.resolve(state, life.COURSE)
        for _ in range(2):
            life.resolve(state, life.SHIFT)
        life.resolve(state, life.YEAR)
        life.resolve(state, life.SHIFT)
        life.resolve(state, life.PROMOTE)
        self.assertIn("Lead printer", life.resolve(state, "What is my job?")["narration"])
        self.assertNotIn(life.PROMOTE, choices(state))
        self.assertNotIn(life.MENTOR, choices(state))
        for _ in range(2):
            life.resolve(state, life.YEAR)
        self.assertIn(life.MENTOR, choices(state))
        life.resolve(state, life.MENTOR)
        state = json.loads(json.dumps(state))
        previous = state["life_paths"]["bonds"]
        life.resolve(state, life.YEAR)
        self.assertEqual(state["life_paths"]["bonds"], previous + 2)
        self.assertNotIn(life.MENTOR, choices(state))

    def test_service_replay_reopen_restart_and_large_age(self):
        with TemporaryDirectory() as folder:
            database = Path(folder) / "campaigns.sqlite3"
            service = Campaigns(database, Narrator())
            initial = service.create({"play_mode": "life_paths", "hero": "Robin",
                                      "character": {"profile": {"age": 9999, "starting_resources": "$7,000"}}})
            move = {"action": life.BUY, "version": 0, "request_id": "buy"}
            result = service.turn(initial["id"], move)
            self.assertEqual(service.turn(initial["id"], move)["dashboard"], result["dashboard"])
            with self.assertRaises(RequestError):
                service.turn(initial["id"], {**move, "action": life.RENT})
            year = service.turn(initial["id"], {"action": life.YEAR, "version": 1, "request_id": "year"})
            service = Campaigns(database, Narrator())
            loaded = service.get(initial["id"])
            self.assertEqual(loaded["hero"]["profile"]["age"], 10000)
            self.assertEqual(loaded["dashboard"], year["dashboard"])
            self.assertIn(life.SELL, [action for group in loaded["life_choices"] for action in group["actions"]])
            first = service.restart(initial["slot"], {"campaign_id": initial["id"], "version": 2})
            self.assertEqual(first["play_mode"], "life_paths")
            self.assertEqual(first["hero"], initial["hero"])
            self.assertEqual(first["dashboard"], initial["dashboard"])

    def test_three_long_playthroughs_and_every_offered_choice(self):
        # Replay the same actions after JSON reloads, from three different entry points.
        for starting_age in (0, 17, 65):
            state = new_life(age=starting_age)
            reload = copy.deepcopy(state)
            for year in range(125):
                for turn in range(3):
                    view = life.describe(state)
                    calendar = choices(state)
                    self.assertEqual(len(set(calendar)), len(calendar))
                    self.assertLessEqual(len(view["suggestions"]), 2)
                    for action in calendar:
                        branch = copy.deepcopy(state)
                        before = branch["life_paths"]["commitments"]
                        outcome = life.resolve(branch, action)
                        self.assertTrue(outcome["narration"])
                        if action == life.YEAR:
                            self.assertEqual(branch["hero"]["profile"]["age"], starting_age + year + 1)
                        elif action == "Review housing options":
                            self.assertEqual(branch, state)
                        else:
                            self.assertEqual(branch["life_paths"]["commitments"], before - 1, action)
                    options = [action for action in calendar if action not in (life.YEAR, "Review housing options")]
                    selected = options[(year + turn) % len(options)]
                    self.assertEqual(life.resolve(state, selected), life.resolve(reload, selected))
                self.assertEqual(life.resolve(state, life.YEAR), life.resolve(reload, life.YEAR))
                reload = json.loads(json.dumps(reload))
                self.assertEqual(state, reload)
                record = state["life_paths"]
                self.assertGreaterEqual(record["savings"], 0)
                for field in ("learning", "wellbeing", "bonds"):
                    self.assertTrue(0 <= record[field] <= 100)
                self.assertEqual(life.describe(state)["status"], "active")
            self.assertEqual(state["hero"]["profile"]["age"], starting_age + 125)


if __name__ == "__main__":
    unittest.main()
