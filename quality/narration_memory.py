import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import MagicMock, patch

from brackenreach import story
from brackenreach.story_memory import ARCHIVE_BYTES, ARCHIVE_TURNS
from brackenreach.app import Campaigns, JOURNAL_PAGE_TURNS, STORY_HISTORY_TURNS, saved_story_context
from brackenreach.narrator import DIRECT_RESPONSE, RECALL_PROMPT, Narrator


class StoryMemoryTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.database = Path(directory.name) / "campaigns.sqlite3"
        self.narrator = Narrator("http://127.0.0.1:11434/v1/chat/completions", "test")

    def act(self, service, view, action):
        return service.turn(view["id"], {"action": action, "version": view["version"],
                                         "request_id": f"turn-{view['version']}"})

    def test_saved_actions_and_scenes_are_rebuilt_after_reopen(self):
        service = Campaigns(self.database, self.narrator)
        opening = "Elena prefers the booth beside the kitchen window."
        first_action = "I tell Elena that I promised to bring a cardamom loaf on Thursday."
        first_scene = "Elena pencils Thursday into a notebook."
        second_action = "I ask Elena about the rain."
        second_scene = "Elena says the rain began just before lunch."
        with patch.object(Narrator, "complete", side_effect=[opening, first_scene, second_scene, "Another story opens."]):
            view = service.create({"hero": "Alex", "premise": "Build a relationship with a housewife named Elena"})
            view = self.act(service, view, first_action)
            view = self.act(service, view, second_action)
            service.create({"hero": "Jamie", "premise": "Become a millionaire"})

        reopened = Campaigns(self.database, self.narrator)
        query = "What did I promise to bring, and on which day?"
        with patch.object(Narrator, "complete", return_value="Elena repeats the promise.") as complete:
            updated = self.act(reopened, reopened.get(view["id"]), query)
        _, context = complete.call_args.args
        self.assertEqual(context["opening"], opening)
        self.assertEqual(context["recent_story"], [
            {"action": first_action, "narration": first_scene},
            {"action": second_action, "narration": second_scene},
        ])
        self.assertEqual(context["player_action"], query)
        self.assertEqual(updated["turns"][-1]["source"], "model")

    def test_explicit_recall_preserves_story_state(self):
        for premise in ("Become a millionaire", "Build a relationship with a housewife",
                        "Fight pirates in a huge thunderstorm"):
            with self.subTest(premise=premise):
                state = story.new_story({"name": "Alex", "hp": 10}, premise)
                expected = dict(state, turn=1)
                outcome = story.resolve(state, "I ask our friend to repeat the name.", "talk")
                self.assertIsNone(outcome["roll"])
                self.assertEqual(state, expected)

    def test_natural_recall_questions_leave_new_questions_in_the_scene(self):
        for question in ("What did I promise to bring?", "Who was the first person we met?",
                         "Where are we supposed to meet again?", "What was our condition?",
                         "Do you remember what I chose?", "What did Mira promise me?",
                         "What did Mira say she would bring?", "Who promised to bring the bell?",
                         "Where did Captain Sáenz tell us to meet", "Which route did Mira choose?",
                         "What did Mira say? Who agreed to meet her?", "When did Noor say we could leave?",
                         "What did Mira say she’d bring?"):
            with self.subTest(question=question):
                self.assertTrue(story.is_recall(question))
        for action in ("I ask the guard what we should do next.", "What if I go up again?",
                       "I ask Mira what we discussed earlier.", "What should Mira promise?",
                       "Who built the citadel?", "Why did the vault collapse?", "What did the historian say about tides?",
                       "I ask Mira, ‘What did Leo promise you?’", "Mira, what did Leo promise you?",
                       "What did you promise me, Mira?",
                       "What did Mira promise? Then I open the case.", "What would Mira say she would bring?"):
            with self.subTest(action=action):
                self.assertFalse(story.is_recall(action))

    def test_plain_past_questions_read_the_reopened_journal_and_its_revision(self):
        service = Campaigns(self.database, Narrator())
        view = service.create({"hero": "Sable", "premise": "A theater is preparing a lantern ceremony."})
        promise = "I note that Mira promised to lend us the bronze bell on Tuesday."
        revision = "Actually, Thursday works for Mira to lend us the bronze bell."
        view = self.act(service, view, promise)
        for index in range(JOURNAL_PAGE_TURNS + 4):
            view = self.act(service, view, f"I number placard {index}.")
            if index == 15:
                view = self.act(service, view, revision)

        reopened = Campaigns(self.database, self.narrator)
        for question in ("What did Mira promise me?", "What did Mira say she would bring?",
                         "Who promised to bring the bell?"):
            with self.subTest(question=question):
                with patch.object(Narrator, "complete", return_value="Mira promised the bronze bell for Thursday.") as complete:
                    view = self.act(reopened, reopened.get(view["id"]), question)
                prompt, context = complete.call_args.args
                self.assertIn(RECALL_PROMPT, prompt)
                evidence = [turn["action"] for turn in context["campaign_record"]]
                self.assertIn(promise, evidence)
                self.assertIn(revision, evidence)
                self.assertEqual(view["turns"][-1]["source"], "model")
                self.assertIsNone(view["turns"][-1]["roll"])

        with patch.object(Narrator, "complete", return_value="The caretaker says the vault floor began to sag.") as complete:
            self.act(reopened, view, "Why did the vault collapse?")
        first_response = complete.call_args_list[0]
        self.assertIn(DIRECT_RESPONSE, first_response.args[0])
        self.assertEqual(first_response.kwargs["limit"], 84)

        other = service.create({"hero": "Selwyn", "slot": 2, "premise": "Selwyn prepares a dance."})
        self.act(service, other, "Selwyn promises a flute to the dancers.")
        with patch.object(Narrator, "complete") as complete:
            missing = self.act(reopened, reopened.get(view["id"]), "What did Selwyn promise me?")
            missing = self.act(reopened, missing, "What did Selwyn promise me?")
        complete.assert_not_called()
        self.assertEqual(missing["turns"][-1]["narration"], "I can’t verify that in this campaign’s journal.")

    def test_token_limit_keeps_complete_prose_without_open_dialogue(self):
        state = story.new_story({"name": "Alex"}, "Become a millionaire")
        opener = MagicMock()
        response = opener.open.return_value.__enter__.return_value
        response.read.return_value = json.dumps({"choices": [{"finish_reason": "length", "message": {
            "content": 'A customer approaches. "I can help. I have a',
        }}]}).encode()
        with patch("brackenreach.narrator.build_opener", return_value=opener):
            result = self.narrator.improvise(story.describe(state), "I open my stall", "Someone arrives.")
        self.assertEqual(result, ("A customer approaches.", "model"))

    def test_opening_calls_model_with_the_premise_and_starting_scene(self):
        state = story.new_story({"name": "Alex"}, "Become a millionaire")
        view = story.describe(state)
        with patch.object(Narrator, "complete", return_value="A customer knocks.") as complete:
            result = self.narrator.improvise(view, None, story.opening(state))
        self.assertEqual(result, ("A customer knocks.", "model"))
        prompt, data = complete.call_args.args
        self.assertIn("without writing the player's speech, actions, thoughts, or feelings", prompt)
        self.assertEqual(data, {
            "mode": view["story"]["mode"], "premise": "Become a millionaire",
            "player_character_name": "Alex", "scene": view["location"],
            "scene_details": view["description"], "objective": view["objective"],
        })

    def test_storyteller_retries_when_it_speaks_for_the_player(self):
        state = story.new_story({"name": "Alex"}, "Become a millionaire")
        invalid = '"I can afford that," you say before signing the contract.'
        revised = 'The landlord slides the lease across the desk. "Take a look when you have a minute."'
        with patch.object(Narrator, "complete", side_effect=[invalid, revised]) as complete:
            result = self.narrator.improvise(story.describe(state), "I look at the lease", "The lease is ready.")
        self.assertEqual(result, (revised, "model"))
        self.assertIn("End before any further action or speech from the player", complete.call_args.kwargs["cue"])

    def test_storyteller_keeps_its_voice_outside_quoted_dialogue(self):
        state = story.new_story({"name": "Ione"}, "An orchard with marks cut into its arches.", open_story=True)
        view = story.describe(state)
        action = "I check the wood. What mark do I see carved into it?"
        answer = 'A six-pointed star is cut into the arch. The keeper says, “I carved it.”'
        for invalid in ("I check the wood and see a six-pointed star.", "The arch is cold. I’ll touch the star.",
                        "The keeper steps back. We see a six-pointed star."):
            with self.subTest(narration=invalid):
                with patch.object(Narrator, "complete", side_effect=[invalid, answer]) as complete:
                    result = self.narrator.improvise(view, action, "The oldest arch is near.")
                self.assertEqual(result, (answer, "model"))
                self.assertEqual(complete.call_count, 2)
                self.assertIn("second person outside quoted character dialogue", complete.call_args.kwargs["cue"])

        with patch.object(Narrator, "complete", return_value=answer) as complete:
            self.assertEqual(self.narrator.improvise(view, action, "The oldest arch is near."), (answer, "model"))
        complete.assert_called_once()

    def test_storyteller_preserves_action_limits_and_answers(self):
        cases = (
            (
                "A kitchen where nobody is allowed to say a word.",
                "I tap the spoon against a bowl twice.",
                "The baker flinches because the unspoken rule is broken.",
                "The baker holds up two fingers in reply.",
                "It follows the established rule",
            ),
            (
                "I'm a detective who does not hear. A photograph arrives.",
                None,
                "You hear the hinge squeak. A photograph slides through the slot.",
                "The door trembles as a photograph slides through the slot.",
                "The player cannot hear",
            ),
            (
                "A photograph has turned up at the station.",
                "I ask the clerk to write back.",
                'The clerk opens a notebook. "I will write back when I have time."',
                'The clerk writes, "A woman in a gray coat brought the photograph just before dawn."',
                "Quote the written reply",
            ),
            (
                "A cook has lost a recipe.",
                "I ask the cook to name the old ingredients.",
                'The cook sighs. "Let me see what I can recall."',
                'The cook says, "Barley and thyme, with a pinch of orange peel."',
                "Give the actual answer",
            ),
            (
                "Letters keep appearing in my coat pocket.",
                "I leave the most recent letter sealed and count the others.",
                "The newest stays sealed. There are three other letters. Mira unfolds them.",
                "There are three other letters. The newest stays sealed.",
                "without opening or unfolding",
            ),
            (
                "The desk is covered in packages.",
                "I keep the last parcel closed and count all the other parcels.",
                "There are four parcels, the last remaining closed.",
                "There are three other parcels. The last stays closed.",
                "only the remaining items are counted",
            ),
            (
                "My aunt's clock is off.",
                "I turn it backward exactly one minute.",
                "The clock ticks forward one minute and sticks.",
                "The clock's minute hand moves back exactly one minute and settles.",
                "original direction and amount",
            ),
        )
        for premise, action, invalid, revised, retry_cue in cases:
            with self.subTest(premise=premise):
                state = story.new_story({"name": "Alex"}, premise, open_story=True)
                with patch.object(Narrator, "complete", side_effect=[invalid, revised]) as complete:
                    result = self.narrator.improvise(story.describe(state), action, "The scene is quiet.")
                self.assertEqual(result, (revised, "model"))
                self.assertIn(retry_cue, complete.call_args.kwargs["cue"])

    def test_story_window_keeps_opening_and_caps_past_turns(self):
        service = Campaigns(self.database, Narrator())
        view = service.create({"hero": "Alex", "premise": "Explore an abandoned library"})
        with service.connect() as database:
            saved_turns = [(view["id"], f"Move {index}", f"Scene {index}") for index in range(20)]
            database.executemany("INSERT INTO turns(campaign_id, action, narration) VALUES (?, ?, ?)", saved_turns)
            opening, history, archive = saved_story_context(database, view["id"])
        self.assertEqual(opening, view["turns"][0]["narration"])
        self.assertEqual(len(history), STORY_HISTORY_TURNS)
        self.assertEqual(history[0]["action"], "Move 10")
        self.assertEqual(history[-1]["action"], "Move 19")
        self.assertEqual(archive, [])

    def test_remembers_old_npc_promise_and_decision_after_reopening(self):
        completion = MagicMock()
        local_narrator = Narrator(local_completion=completion)
        service = Campaigns(self.database, local_narrator)
        first_actions = [
            "I open the library door and step into the light.",
            "I promise to bring a blue enamel key to Osric on Friday.",
            "I decide to give the guild archive to the neighborhood council.",
        ]
        scenes = [
            "Archivist Isidora Pell waves from behind the desk.",
            "Osric notes the delivery on a tablet.",
            "The members applaud and formally record the agreement.",
        ]
        completion.side_effect = ["Rain falls.", *scenes, *(["Dust settles."] * 13)]
        view = service.create({"hero": "Alex", "premise": "Explore an abandoned library"})
        for action in first_actions + [f"I inspect reflection number {index}." for index in range(13)]:
            view = self.act(service, view, action)
        unrelated = Campaigns(self.database, Narrator())
        other = unrelated.create({"hero": "Joss", "premise": "Explore a new archive"})
        self.act(unrelated, other, "I promise to bring a ruby key to the wizard.")

        reopened = Campaigns(self.database, local_narrator)
        query = "Remind me who the first NPC was, what I promised, and the big decision I made at the start."
        completion.side_effect = None
        completion.return_value = "The archivist answers from her notes."
        self.act(reopened, reopened.get(view["id"]), query)
        context = json.loads(completion.call_args.args[1].split("\n\n", 1)[0])
        self.assertEqual(len(context["recent_story"]), STORY_HISTORY_TURNS)
        self.assertFalse(set(first_actions).intersection(turn["action"] for turn in context["recent_story"]))
        self.assertEqual([event["action"] for event in context["campaign_record"]], first_actions)
        self.assertEqual([event["narration"] for event in context["campaign_record"]], scenes)
        self.assertEqual(context["opening"], "Rain falls.")
        self.assertNotIn("engine_update", context)

    def test_compact_recall_keeps_recent_actions_and_later_corrections(self):
        older = {"turn_id": 1, "action": "I promise to bring a blue enamel key to Osric on Friday.",
                 "narration": "Osric notes the delivery."}
        decision = {"action": "I decide to send the guild archive to the neighborhood council. "
                    "I transfer its seals and all of the letters that tell how the council was formed. "
                    "I leave the ledger in the hall under the care of the council, then return to the quay.",
                    "narration": "The council accepts the archive."}
        correction = {"action": "Saturday works.", "narration": "Osric puts down his cup."}
        filler = [{"action": f"I inspect stone number {index}.", "narration": "Dust settles."} for index in range(7)]
        recent = [decision, *filler[:2], correction, *filler[2:]]
        query = "Remind me what I promised to Osric and what I decided to do with the guild archive."
        state = story.new_story({"name": "Alex"}, "Find an old key")
        with patch.object(Narrator, "complete", return_value="Osric repeats your plans.") as complete:
            self.narrator.improvise(story.describe(state), query, "Someone pauses to remember.",
                                   recent, ["No dice rolled."], opening="Osric waits at the inn.", earlier=[older])
        _, context = complete.call_args.args
        self.assertEqual(context, {
            "premise": "Find an old key", "player_character_name": "Alex",
            "opening": "Osric waits at the inn.", "campaign_record": [older], "recent_story": recent,
            "established_clues": [], "player_action": query,
        })

    def test_backfills_saved_turns_and_caps_archive_in_a_large_campaign(self):
        service = Campaigns(self.database, Narrator())
        view = service.create({"hero": "Alex", "premise": "Explore an abandoned library"})
        with service.connect() as database:
            origin = "I meet Doctor Ayla Gómez and promise to repay 47 silver crowns."
            rows = [(view["id"], origin, "Doctor Ayla Gómez keeps a silver ledger.")]
            rows += [(view["id"], f"I make promise number {index}. " + ("Remarkably long text. " * 16),
                      "A new bookkeeping chapter begins. " * 40) for index in range(40)]
            database.executemany("INSERT INTO turns(campaign_id, action, narration) VALUES (?, ?, ?)", rows)
        service = Campaigns(self.database, self.narrator)
        with service.connect() as database:
            _, _, archive = saved_story_context(database, view["id"], "Remind me of the first promise to Gomez.")
        self.assertEqual(archive[0]["action"], origin)
        self.assertLessEqual(len(archive), ARCHIVE_TURNS)
        size = sum(len(turn["action"].encode()) + len(turn["narration"].encode()) for turn in archive)
        self.assertLessEqual(size, ARCHIVE_BYTES)

    def test_archived_recall_keeps_a_nearby_implicit_correction_and_excludes_another_campaign(self):
        games = Campaigns(self.database, Narrator())
        view = games.create({"hero": "Alex", "premise": "Help the archive deliver rare objects."})
        other = games.create({"hero": "Jo", "premise": "Catalog the museum."})
        promise = "I promise Mira I will deliver the cobalt sextant on Friday."
        correction = "Saturday works."
        unrelated = "I promise Mira I will deliver the coral compass on Monday."
        view = self.act(games, view, promise)
        self.act(games, other, unrelated)
        view = self.act(games, view, correction)
        for index in range(12):
            view = self.act(games, view, f"I inspect the archive wall panel {index}.")

        reopened = Campaigns(self.database, self.narrator)
        query = "When did I promise Mira I would deliver the cobalt sextant?"
        with reopened.connect() as db:
            foreign_turn = db.execute("SELECT id FROM turns WHERE campaign_id = ? AND action = ?",
                                      (other["id"], unrelated)).fetchone()[0]
            db.execute("INSERT INTO story_memory_terms VALUES (?, ?, ?, ?)",
                       (view["id"], "sextant", foreign_turn, 99))
            _, recent, archive = saved_story_context(db, view["id"], query)
        archived_actions = [event["action"] for event in archive]
        self.assertEqual(archived_actions, [promise, correction])
        self.assertFalse(any(event["action"] == correction for event in recent))

    def test_recall_finds_an_older_constraint_and_preserves_the_original_wording(self):
        games = Campaigns(self.database, Narrator())
        view = games.create({"hero": "Reed", "premise": "Travel with the library group."})
        constraint = "We travel together only if we never enter the north cellar."
        view = self.act(games, view, constraint)
        for index in range(12):
            view = self.act(games, view, f"I count another window at the library, {index}.")

        reopened = Campaigns(self.database, self.narrator)
        query = "What was our condition?"
        with reopened.connect() as db:
            _, _, archive = saved_story_context(db, view["id"], query)
        self.assertEqual([event["action"] for event in archive], [constraint])

    def test_recall_keeps_a_distant_explicit_correction_after_reopening(self):
        games = Campaigns(self.database, Narrator())
        view = games.create({"hero": "Alex", "premise": "Help the archive deliver rare objects."})
        other = games.create({"hero": "Jo", "premise": "Catalog rare instruments at the observatory."})
        promise = "I promise Mira I will deliver the cobalt sextant on Friday."
        correction = "I reschedule delivery of the cobalt sextant from Friday to Saturday."
        foreign = "I reschedule delivery of the cobalt sextant from Friday to Sunday."
        unrelated = "I reschedule delivery of the bronze chronometer from Friday to Monday."
        view = self.act(games, view, promise)
        for index in range(9):
            view = self.act(games, view, f"I inspect archive wall panel {index}.")
        view = self.act(games, view, correction)
        self.act(games, other, foreign)
        view = self.act(games, view, unrelated)
        for index in range(18):
            view = self.act(games, view, f"I examine the cobalt sextant by window {index}.")

        reopened = Campaigns(self.database, self.narrator)
        query = "Remind me what I originally promised Mira, and when it is due now."
        with reopened.connect() as db:
            _, recent, archive = saved_story_context(db, view["id"], query)
        self.assertNotIn(correction, [event["action"] for event in recent])
        self.assertEqual([event["action"] for event in archive], [promise, correction])

    def test_recall_prefers_corrections_about_the_requested_subjects(self):
        games = Campaigns(self.database, Narrator())
        view = games.create({"hero": "Alex", "premise": "Help the archive deliver rare objects."})
        promise = "I promise Mira I will deliver the cobalt sextant to the northern harbor on Friday."
        decision = "I decide to send the guild archive to the western hall council."
        new_date = "Correction: I will deliver the cobalt sextant on Saturday to Mira."
        new_recipient = "Correction: I will send the guild archive to the lighthouse keeper."
        actions = [promise, decision, "I count the windows.", "I brush off my sleeve.", "I watch the rain.",
                   new_date, new_recipient, "I light another candle.",
                   "Actually, I will deliver the coral compass to the northern harbor on Tuesday instead.",
                   "Actually, I send the artisans the red recipe book in the western hall instead."]
        for action in actions + [f"I inspect the floorboard at step {index}." for index in range(12)]:
            view = self.act(games, view, action)

        query = ("Remind me of the original promise and current day for the cobalt sextant, "
                 "and my original decision and latest recipient for the guild archive.")
        with games.connect() as db:
            _, _, archive = saved_story_context(db, view["id"], query)
        archived_actions = [event["action"] for event in archive]
        for event in (promise, decision, new_date, new_recipient):
            self.assertIn(event, archived_actions)

    def test_journal_pages_preserve_every_turn_and_earlier_feedback(self):
        service = Campaigns(self.database, Narrator())
        view = service.create({"hero": "Alex", "premise": "Explore an abandoned library"})
        count = JOURNAL_PAGE_TURNS * 2 + 2
        with service.connect() as database:
            database.executemany("INSERT INTO turns(campaign_id, action, narration) VALUES (?, ?, ?)",
                                 [(view["id"], f"Page {index}", "The page turns.") for index in range(count)])
            first_player_turn = database.execute("SELECT min(id) FROM turns WHERE action IS NOT NULL").fetchone()[0]
        updated = service.feedback(view["id"], first_player_turn, {"rating": "helpful", "note": "  Read again  "})
        self.assertNotIn(first_player_turn, [turn["id"] for turn in updated["turns"]])
        self.assertEqual(updated["turn_feedback"], {
            "id": first_player_turn, "feedback": {"rating": "helpful", "note": "Read again"},
        })

        latest = service.get(view["id"])
        middle = service.history(view["id"], latest["before_turn_id"])
        first = service.history(view["id"], middle["before_turn_id"])
        self.assertEqual(len(latest["turns"]), JOURNAL_PAGE_TURNS)
        self.assertEqual(len(middle["turns"]), JOURNAL_PAGE_TURNS)
        self.assertIsNone(first["before_turn_id"])
        self.assertIsNone(first["turns"][0]["action"])
        self.assertEqual(first["turns"][1]["feedback"], updated["turn_feedback"]["feedback"])
        all_actions = [turn["action"] for page in (first, middle, latest) for turn in page["turns"][1 if page is first else 0:]]
        self.assertEqual(all_actions, [f"Page {index}" for index in range(count)])
        cleared = service.feedback(view["id"], first_player_turn, {"rating": "", "note": ""})
        self.assertEqual(cleared["turn_feedback"], {"id": first_player_turn, "feedback": None})
        self.assertIsNone(service.history(view["id"], middle["before_turn_id"])["turns"][1]["feedback"])
