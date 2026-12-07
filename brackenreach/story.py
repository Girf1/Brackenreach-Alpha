"""Learn a story's genre from its premise and run the local story rules."""

from collections import Counter
import math
import random
import re

from . import character_profile, life_paths, spellbook, tabletop
from .story_safety import is_sfw


LABELS = {
    "relationship": "Relationship story",
    "business": "Business simulation",
    "adventure": "Tabletop adventure",
    "general": "Open story",
}
PLAY_MODES = {"tabletop": "Tabletop Adventure", "life_paths": "Life Paths", "free_roam": "Free Roam"}
DEFAULT_PREMISES = {
    "tabletop": "At dusk, a bell rings beneath a sealed mountain pass. A courier has vanished on the far side.",
    "life_paths": "An ordinary life begins. The people you spend time with and the choices you make shape the years ahead.",
}
FINISHED_SCENES = {"complete", "defeated"}
MILLION_DOLLAR_MILESTONE = "Your business reached a fictional valuation of one million dollars."

EXAMPLES = {
    "relationship": (
        "quiet domestic life a housewife builds a friendship at home",
        "adult neighbors cook dinner and learn to trust each other",
        "build a relationship with a homemaker or a spouse",
        "dating an adult partner slow romance affection and consent",
        "work through differences with my wife and grow closer",
        "making friends with a house husband and family next door",
        "slice of life at a cafe friendship and everyday conversations",
        "married couple shares household routines and gets to know each other",
    ),
    "business": (
        "become a millionaire from scratch by building a small business",
        "start an enterprise find customers and make money",
        "build wealth by growing a company as an entrepreneur",
        "run a bakery balance the budget and earn a profit",
        "invest in a fictional shop and grow sales and revenue",
        "financial success build a profitable startup and reach a million dollars",
        "turn savings into a thriving business budget expenses customers",
        "a career trading stocks becoming rich and managing capital",
    ),
    "adventure": (
        "pirates board a boat at sea in a huge thunderstorm",
        "fight raiders on a sailing ship lashed by storms",
        "fantasy tabletop adventure with a dnd quest and a dragon",
        "find a magical relic in a dungeon and defeat a monster",
        "explore ancient ruins with dice and a sword",
        "an epic knight confronts a cursed creature in a castle adventure",
        "navigate a thunderstorm on a pirate ship and survive the battle",
        "hunt for treasure and fight buccaneers on a galleon",
        "salvage cargo from a shipwreck and survey a sunken wreck in calm water",
        "chart a calm passage across open sea on a boat and take bearings along the coast",
    ),
    "general": (
        "science fiction first contact an alien signal at a research station",
        "solve a mystery and discover who stole an object from a museum",
        "explore a quiet life as an artist collecting paintings",
        "run a relay race win a tournament and train for sports",
        "a funny day at school or a surreal dream story",
        "survive a long winter in an isolated research facility",
    ),
}

STOP = set("a an the to of at by in on for and or as with from i me my want would like can it be is am do get start kind story scenario about where character player campaign one just really this".split())
FORMS = {"wives": "wife", "lives": "life", "dungeons": "dungeon", "building": "build", "becoming": "become", "fighting": "fight", "storms": "storm", "shipboard": "ship", "sailing": "sail", "running": "run", "getting": "get"}
NEGATED_STYLE = re.compile(r"\b(?:no|without|not(?:\s+a)?|do(?:n't| not) want)\s+(?:any\s+)?(?:d\s*&\s*d|dnd|fantasy|dice|combat|adventures?|pirates?|romance|business)\b", re.I)
CURRENT_AGE = re.compile(r"^\s*how old am i(?: now| again)?[?.!]*\s*$", re.I)
RECALL = re.compile(
    r"\b(?:remind (?:me|us)|read back)\b|\bask\b[^.!?]*\bto (?:repeat|recall)\s+"
    r"(?:what|when|where|who|the (?:name|password|words?|number|details?|story|facts?))\b|"
    r"^\s*(?:do|can|could) you remember\b|"
    r"^\s*(?:what|which|who|whom|when|where|how many|how much)\s+[^.!?]{0,100}"
    r"\b(?:did (?:i|we)|earlier|previously|last (?:turn|time|session))\b|"
    r"^\s*(?:what|which|who|when|where) (?:was|were|is|are)\s+[^.!?]{0,100}\bagain\s*[?.!]*\s*$|"
    r"^\s*(?:what|which|who) (?:was|were) (?:our|my|the) "
    r"(?:first|original|promise|agreement|conditions?|limits?|rules?|decision)\b",
    re.I,
)
PAST_RECALL = re.compile(
    r"(?:what|which|who|whom|when|where|why|how)\b[^.!?;\n]{0,50}?\bdid\s+"
    r"(?P<subject>(?!you\b)[^,.!?;\n]{1,64}?)\s+"
    r"(?:promise|pledge|swear|vow|agree|decide|choose|pick|commit|settle on|(?:tell|write to) (?:me|us)|"
    r"say(?:\s+(?:i|we|she|he|they|you)(?:['’]d|\s+(?:had|would|was|were|could))|(?=\s*[?!.]?$)))\b"
    r"[^.!?;\n]*[?!.]?|"
    r"(?:who|which (?:character|person|one of (?:them|us)))\s+"
    r"(?:promised|pledged|swore|vowed|agreed|decided|chose|picked|committed|settled on|told (?:me|us))\b"
    r"[^.!?;\n]*[?!.]?",
    re.I,
)


def is_recall(action):
    if not action:
        return False
    if RECALL.search(action) or CURRENT_AGE.fullmatch(action):
        return True
    # A follow-up move after a question still needs the normal scene response.
    return all(PAST_RECALL.fullmatch(part) for part in re.split(r"\?\s*(?=\S)", action.strip()))


def named_recall_subject(action):
    question = PAST_RECALL.fullmatch(action.strip())
    subject = question.group("subject") if question else None
    if not subject or subject.casefold() == "i":
        return None
    names = subject.split()
    if all(name[0].isupper() and re.fullmatch(r"[^\W\d_]+(?:[’'-][^\W\d_]+)*", name) for name in names):
        return names
    return None


def _words(text):
    text = NEGATED_STYLE.sub("", text.casefold()).replace("d&d", "dnd")
    tokens = []
    for word in re.findall(r"[^\W\d_]+", text):
        if word in STOP:
            continue
        word = FORMS.get(word, word)
        if len(word) > 4 and word.endswith("s") and not word.endswith("ss"):
            word = word[:-1]
        tokens.append(word)
    return tokens


def _features(text):
    tokens = _words(text)
    return Counter(dict.fromkeys(tokens, 1.0) | dict.fromkeys(zip(tokens, tokens[1:]), 0.7))


def _norm(vector):
    return math.sqrt(sum(value * value for value in vector.values()))


TRAINING = {
    mode: [(vector, _norm(vector)) for example in examples if (vector := _features(example))]
    for mode, examples in EXAMPLES.items()
}


def classify_premise(text):
    """Predict with supervised cosine neighbors and abstain on weak evidence."""
    query = _features(text)
    length = _norm(query)
    if not length:
        return "general", 0.0
    scores = {}
    for mode, examples in TRAINING.items():
        similarities = sorted((sum(value * known.get(key, 0.0) for key, value in query.items()) / (length * size)
                               for known, size in examples), reverse=True)
        scores[mode] = similarities[0] + 0.12 * sum(similarities[1:3])
    best, runner, *_ = sorted(scores, key=scores.get, reverse=True)
    score = scores[best]
    margin = score - scores[runner]
    confidence = round(min(1.0, 0.75 * score + 0.5 * margin), 2)
    return (best, confidence) if score >= 0.14 and margin >= 0.035 else ("general", confidence)


def _contains(text, pattern):
    return re.search(pattern, text, flags=re.I) is not None


def _partner(text):
    match = re.search(r"\b(?:housewife|homemaker|house husband|wife|husband|spouse|partner|woman|man)\s+"
                      r"(?:named|called)\s+([^\W\d_][^\W\d_’'-]{0,27}(?:[’'-][^\W\d_]{1,14})?)\b",
                      text, flags=re.I)
    return match.group(1).title() if match else "Mira"


def _adventure_frame(text):
    prohibited = r"(?:pirates?|storms?|thunderstorms?)"
    text = re.sub(rf"\b(?:no|without|avoid)\s+(?:any\s+)?{prohibited}(?:\s+(?:or|and)\s+{prohibited})*\b", "", text, flags=re.I)
    if not _contains(text, r"\b(?:pirates?|boats?|ships?|galleons?|sailed|sailing|buccaneers?|sea|aboard|shipwreck)\b"):
        return "overland"
    piracy = _contains(text, r"\b(?:pirates?|buccaneers?|corsairs?|boarding raid)\b")
    storm = _contains(text, r"\b(?:thunderstorms?|storms?|tempests?|squalls?|lightning)\b")
    if storm and piracy:
        return "pirate-storm"
    if piracy:
        return "pirates"
    if storm:
        return "storm"
    if _contains(text, r"\b(?:salvage|shipwreck|wreck|sunken|wreckage)\b"):
        return "salvage"
    return "seafaring"


def _scene(text, mode):
    if mode == "relationship":
        partner = _partner(text)
        if _contains(text, r"\b(?:housewife|homemaker|house husband|stay.at.home)\b"):
            return "An Open Door", f"{partner}’s Kitchen", f"{partner}, an adult homemaker, offers tea and a chance to talk while rain settles over the neighborhood."
        if _contains(text, r"\b(?:wife|husband|spouse|married)\b"):
            return "Room for Each Other", "Home", f"{partner} sits at the kitchen table after a long day. There’s time to hear how they feel and talk about what matters to you both."
        return "A Little Closer", "Neighborhood Café", f"{partner} waves from a quiet corner table and gestures to the empty seat. There’s time to get to know each other."
    if mode == "business":
        if _contains(text, r"\b(?:bakery|baker|bread|pastry)\b"):
            return "First Batch", "Your Bakery", "An empty display case, a working oven, and enough reserve for a first batch give you somewhere to start."
        if _contains(text, r"\b(?:millionaire|million\w*|wealth|fortune|rich)\b"):
            return "The First Million", "Your Workroom", "You have a modest reserve and a choice of customers to serve. Your fictional goal is to grow the business to a million dollars in value."
        return "Opening the Books", "Your Workroom", "A new business begins with a small reserve, a blank ledger, and one neighborhood to get to know."
    if mode == "adventure":
        frame = _adventure_frame(text)
        if frame == "pirate-storm":
            return "Thunder on the Blackwater", "The Storm-Lashed Deck", "A thunderstorm drives your ship off course. Through the rain, a pirate vessel cuts across your bow."
        if frame == "pirates":
            return "A Flag Across the Water", "The Quarterdeck", "A ship bearing a pirate flag closes the distance. Its captain raises a speaking trumpet above the rail."
        if frame == "storm":
            return "Under the Breaking Sky", "The Storm-Lashed Deck", "The wind shifts as a storm rolls in. The crew looks to you for the safest way through the swell."
        if frame == "salvage":
            return "What the Water Kept", "The Salvage Deck", "The sea lies calm over a wreck. A rope disappears below the surface, and your crew waits for your signal to begin surveying it."
        if frame == "seafaring":
            return "A Line Across the Blue", "Open Water", "Clear weather gives you time to take bearings. Two routes open ahead, one along the coast and one straight out to sea."
        if _contains(text, r"\b(?:dungeon|crypt|ruins?|tomb)\b"):
            return "Beyond the Broken Gate", "The Ruins", "Old stone gives way to a chamber lit by a cold blue flame. Something moves beyond the doorway."
        return "A Dangerous Crossing", "The Frontier", "A half-buried sign points onward. Ahead, an old watch post commands the only safe route through."
    if _contains(text, r"\b(?:mystery|detective|stolen|museum)\b"):
        return "A Missing Piece", "The Quiet Gallery", "A gap in the gallery tells you something important is missing. The last visitor hasn’t left yet."
    if _contains(text, r"\b(?:alien|spaceship|orbit|astronaut|space station)\b"):
        return "A Signal in the Dark", "Observation Deck", "An unlisted signal repeats in the silence beyond the windows. It seems to be waiting for an answer."
    if _contains(text, r"\b(?:race|sports?|tournament|athlete|football)\b"):
        return "The Next Whistle", "Training Ground", "The ground is empty except for a coach lining up the first drill. You have time to decide what to work on."
    if _contains(text, r"\b(?:ghost|spirit|specter)\b") and _contains(text, r"\b(?:photo\w*|camera|mirror)\b"):
        return "The Second Figure", "An Empty Sitting Room", "A camera shutter clicks. In the developed image, you’re visible in the chair that everyone remembers being empty. Someone reaches for the picture."
    return "An Unwritten Scene", "The Opening Scene", "There's room to decide what happens first. Introduce someone, set a place, or put your character into motion."


def plan(premise, *, open_story=False, play_mode=None):
    if play_mode:
        return {"mode": "adventure" if play_mode == "tabletop" else "general", "mode_label": PLAY_MODES[play_mode],
                "play_mode": play_mode, "style": "open", "title": PLAY_MODES[play_mode],
                "location": {"tabletop": "At the table", "life_paths": "Life journal", "free_roam": "Your world"}[play_mode],
                "description": ""}
    if open_story:
        return {"mode": "general", "mode_label": LABELS["general"], "style": "open",
                "title": "Your Story", "location": "Open story", "description": ""}
    mode, confidence = classify_premise(premise)
    title, location, description = _scene(premise, mode)
    route = {"mode": mode, "mode_label": LABELS[mode], "title": title, "location": location,
             "description": description, "confidence": confidence}
    if mode == "relationship":
        route["partner"] = _partner(premise)
    if mode == "adventure":
        route["frame"] = _adventure_frame(premise)
    return route


def new_story(hero, premise, *, open_story=False, character_focus=None, play_mode=None):
    route = plan(premise, open_story=open_story, play_mode=play_mode)
    state = {"hero": hero, "status": "active", "story": {**route, "premise": premise},
             "clues": [], "outcome": None, "turn": 0}
    if route.get("style") == "open":
        if character_focus:
            state["story"]["character_focus"] = character_focus
        if play_mode == "life_paths":
            life_paths.start(state)
        elif play_mode == "tabletop":
            tabletop.start(state)
        if magic := spellbook.start(hero):
            state["magic"] = magic
        return state
    pressure = {"seafaring": 0, "salvage": 1}.get(route.get("frame"), 2)
    return {**state, "trust": 0, "shared_moments": 0, "cash": 12000, "clients": 0,
            "business_value": 12000, "pressure": pressure, "ground": 0, "progress": 0}


def opening(state):
    route = state["story"]
    hero = state["hero"]["name"]
    if route.get("play_mode") == "life_paths":
        return life_paths.opening(state)
    if route.get("play_mode") == "tabletop":
        return f"{route['premise']}\n\nWhat does {hero} try first?"
    if route.get("play_mode") == "free_roam":
        return f"{route['premise']}\n\nWhere does {hero} begin?"
    if route.get("style") == "open":
        return f"Your story starts with the premise you wrote. What does {hero} do first?"
    if route["mode"] == "general" and route["title"] == "An Unwritten Scene":
        return f"You set the scene for {hero}: {route['premise']}\n\nWhat’s the first thing {hero} does?"
    return f"{route['description']}\n\nWhat does {hero} do?"


def _can_continue(state):
    return state["status"] == "active" or state["status"] in FINISHED_SCENES


def _in_aftermath(state):
    return state["story"]["mode"] == "adventure" and (
        state.get("aftermath", False) or state["status"] in FINISHED_SCENES
    )


def _suggestions(state):
    if not _can_continue(state):
        return []
    mode = state["story"]["mode"]
    if mode == "relationship":
        partner = state["story"].get("partner", "Mira")
        return [f"Ask {partner} how the day went", f"Invite {partner} to cook together", "Share a little about myself", f"Give {partner} some space"]
    if mode == "business":
        return ["Research a business opportunity", "Interview a potential customer", "Launch a small pilot", "Reinvest in the business"]
    if mode == "adventure":
        frame = state["story"].get("frame", "overland")
        if _in_aftermath(state):
            route = "Set a new course" if frame != "overland" else "Continue along the road"
            return ["Rest and tend wounds", "Talk about what happened", route]
        return {
            "pirate-storm": ["Secure the sails", "Scan the pirate deck", "Fight the boarding pirates", "Parley with the pirate captain"],
            "pirates": ["Scan the pirate deck", "Parley with the pirate captain", "Fight the boarding pirates", "Steer toward clear water"],
            "storm": ["Secure the sails", "Scan the horizon", "Talk to the crew", "Steer toward clear water"],
            "salvage": ["Survey the wreck", "Secure the salvage line", "Talk to the crew", "Steer toward clear water"],
            "seafaring": ["Scan the horizon", "Secure the sails", "Talk to the crew", "Steer toward the coast"],
        }.get(frame, ["Scout the route", "Steady the group", "Confront the opposition", "Talk through a way past"])
    return ["Take in the scene", "Talk to someone nearby", "Try a small change"]


def _stat(label, value, maximum=None):
    item = {"label": label, "value": value}
    if maximum is not None:
        item["max"] = maximum
    return item


def _dashboard(state):
    mode = state["story"]["mode"]
    if mode == "relationship":
        return {"heading": "Connections", "stats": [_stat("Mutual trust", state["trust"], 6),
                _stat("Shared moments", state["shared_moments"])]}
    if mode == "business":
        return {"heading": "Business ledger", "stats": [_stat("Cash reserve", f"${state['cash']:,}"),
                _stat("Business value", f"${state['business_value']:,}"), _stat("Customers", state["clients"])]}
    if mode == "adventure":
        if _in_aftermath(state):
            readiness = "Recovering" if state["hero"].get("hp", 1) <= 0 else "Ready to set out"
            return {"heading": "Aftermath", "stats": [_stat("Next chapter", readiness)]}
        return {"heading": "Encounter outlook", "stats": [_stat("Danger", state["pressure"], 6),
                _stat("Ground gained", state["ground"], 5)]}
    return {"heading": "Scene notes", "stats": [_stat("Beats played", state["turn"]), _stat("Discoveries", state["progress"])]}


def _open_dashboard(state):
    focus = state["story"].get("character_focus")
    profile = state["hero"].get("profile", {})
    heading = {"character": "Character notes", "family": "Family and life", "craft": "Trade and project",
               "investigation": "Case notes", "exploration": "Expedition notes", "tabletop": "Adventuring notes"}.get(focus)
    if not heading:
        return None
    stats = []
    if focus == "family":
        if "age" in profile:
            stats.append(_stat("Age", profile["age"]))
        elif "life_stage" in profile:
            stats.append(_stat("Life stage", character_profile.STAGES[profile["life_stage"]]))
    if profile.get("goal"):
        stats.append(_stat("Personal goal" if state["story"].get("play_mode") == "free_roam" else "Starting goal",
                           profile["goal"]))
    if profile.get("ties"):
        stats.append(_stat("Family and connections" if state["story"].get("play_mode") == "free_roam" else "Starting connections",
                           profile["ties"]))
    if profile.get("starting_resources"):
        stats.append(_stat("Starting resources", profile["starting_resources"]))
    return {"heading": heading, "stats": stats} if stats else None


def describe(state):
    route = state["story"]
    play_mode = route.get("play_mode")
    if play_mode == "life_paths":
        return {**life_paths.describe(state), "play_mode": play_mode}
    if route.get("style") == "open":
        view = {"chapter": route["title"], "location": route["location"], "description": route["description"],
                "objective": route["premise"], "status": state["status"], "hero": state["hero"],
                "clues": state["clues"], "outcome": state["outcome"], "suggestions": [],
                "encounter": None, "story": route, "dashboard": _open_dashboard(state), "magic": state.get("magic")}
        if play_mode:
            view["play_mode"] = play_mode
            if goal := state["hero"].get("profile", {}).get("goal"):
                view["objective"] = goal
        if play_mode == "tabletop":
            view.update(tabletop.describe(state))
        return view
    partner = route.get("partner", "Mira")
    objectives = {"relationship": f"Get to know {partner} at a pace that works for both of you.",
                  "business": "Find customers and build a sustainable business.",
                  "adventure": "Find a way through the immediate danger.",
                  "general": "Decide where you want this scene to go."}
    objective = objectives[route["mode"]]
    if route["mode"] == "adventure":
        objective = {"salvage": "Survey the wreck and guide the salvage crew.",
                     "seafaring": "Chart a clear passage across open water.",
                     "storm": "Keep your ship safe until the storm passes."}.get(route.get("frame"), objective)
    if route["title"] == "The First Million":
        objective = ("Choose what you want to do with the business after reaching $1,000,000."
                     if state["business_value"] >= 1_000_000 else "Grow your business to $1,000,000 in value.")
    aftermath = _in_aftermath(state)
    if aftermath:
        objective = ("Recover from your injuries before setting out again." if state["hero"].get("hp", 1) <= 0
                     else "Catch your breath, talk about what happened, or choose where to go next.")
    if not _can_continue(state) and state["outcome"]:
        objective = state["outcome"]
    description = state["outcome"] if aftermath and state["outcome"] else route["description"]
    return {"chapter": "Time to Regroup" if aftermath else route["title"], "location": route["location"],
            "description": description, "objective": objective, "status": "active" if _can_continue(state) else state["status"],
            "hero": state["hero"], "clues": state["clues"],
            "outcome": state["outcome"], "suggestions": _suggestions(state), "encounter": None,
            "story": route, "dashboard": _dashboard(state)}


ACTION_TERMS = {
    "relationship": [("rest", r"\b(?:space|pause|wait|leave|rest|later)\b"),
                     ("use", r"\b(?:cook|bake|meal|dinner|tea|help|walk)\b"),
                     ("talk", r"\b(?:ask|talk|tell|introduce|listen|compliment|share|apologize|invite|chat|date|meet)\b")],
    "business": [("use", r"\b(?:invest|reinvest|launch|build|sell|pilot|hire|advertise|expand|price)\w*\b"),
                 ("search", r"\b(?:research|survey|budget|analy[sz]e|compare|plan|study)\w*\b"),
                 ("talk", r"\b(?:interview|negotiate|pitch|ask|talk|contact|customer|client)\w*\b")],
    "adventure": [("rest", r"^(?:i\s+)?rest\b|\b(?:tend (?:my |our )?wounds|catch (?:my|our) breath)\b"),
                  ("travel", r"\b(?:set a new course|continue along the road|set out|head onward|sail (?:on|for|toward))\b"),
                  ("fight", r"\b(?:fight|strike|attack|board the pirate|confront|hold them back)\b"),
                  ("use", r"\b(?:secure|reef|sails?|stead[yi]\w*|steer|repair|rigging|wheel)\b"),
                  ("search", r"\b(?:scan|watch|scout|inspect|lookout|survey)\b"),
                  ("talk", r"\b(?:parley|talk|negotiate|persuade|hail)\b")],
    "general": [("search", r"\b(?:take in|explore|observe|inspect|look)\b"),
                ("talk", r"\b(?:talk|ask|greet|speak)\b"), ("use", r"\b(?:try a small change|make|build)\b")],
}


def action_intent(state, action):
    if state["story"].get("style") == "open":
        return None
    matches = [intent for intent, pattern in ACTION_TERMS[state["story"]["mode"]] if _contains(action, pattern)]
    if _contains(action, r"\b(?:don['’]t|do not|never|instead of|rather than)\b"):
        return None
    if len(matches) > 1 and _contains(action, r"\b(?:or|either)\b"):
        return None
    return matches[0] if matches else None


def _result(narration, facts=(), roll=None):
    return {"narration": narration, "facts": list(facts), "roll": roll}


def _remember(state, clue):
    if clue not in state["clues"]:
        state["clues"].append(clue)


def _relationship(state, intent):
    partner = state["story"].get("partner", "Mira")
    if intent == "fight":
        return _result(f"{partner} takes a step back and asks to pause the conversation. You can give them space or try a calmer approach later.")
    if intent == "rest":
        return _result(f"You give {partner} room to finish what they were doing. Before you go, they say they’d like to pick up the conversation another day.")
    phase = state["trust"]
    if intent == "use":
        state["shared_moments"] += 1
        narration = (f"{partner} sets a second cutting board on the counter. You swap stories as you work, and they ask if you’d like to do this again."
                     if phase < 3 else f"{partner} already has two cups out. You finish the little task together and settle into a comfortable silence.")
    elif intent == "talk":
        lines = (
            f"{partner} sets down their cup and tells you one small thing that made today difficult. They ask what your day was like.",
            f"{partner} remembers a detail from your last conversation. This time they ask what you’d like the two of you to do together.",
            f"{partner} smiles and admits they’ve been looking forward to talking again. They suggest making a plan you both want."
        )
        narration = lines[min(phase // 2, len(lines) - 1)]
    else:
        return _result(f"{partner} lets the silence sit for a moment. There’s time to ask a question, make a small invitation, or leave things here for today.")
    state["trust"] = min(6, state["trust"] + 1)
    if state["trust"] >= 6:
        _remember(state, f"{partner} wants to keep making time for a connection you both choose.")
    return _result(narration, [f"Mutual trust is {state['trust']} out of 6.", f"Shared moments: {state['shared_moments']}."])


def _business(state, action, intent):
    if intent == "search":
        fact = "Customers are describing a recurring problem that current options solve poorly."
        _remember(state, fact)
        return _result("Your notes reveal a recurring problem. The next useful step is to find one person who would pay to have it solved.", [fact])
    if intent == "talk":
        state["clients"] += 1
        state["cash"] += 1500
        state["business_value"] += 8000
        return _business_progress(state, "A customer accepts a small paid trial. The deposit buys you a little time to prove the idea.",
                                  [f"Customers: {state['clients']}.", f"Cash reserve: ${state['cash']:,}."])
    if intent == "use":
        if not state["clients"]:
            state["cash"] = max(0, state["cash"] - 600)
            return _result("You make a small prototype and spend $600 from your reserve. Without a customer, it brings in no sales yet.",
                           [f"Cash reserve: ${state['cash']:,}."])
        if _contains(action, r"\b(?:invest|reinvest|expand|hire)\b"):
            state["cash"] = max(0, state["cash"] - 2000) + 1800 * state["clients"]
            state["business_value"] += 20000 * state["clients"]
            narration = "You put earnings back into delivery capacity. Existing customers buy again, and the business can take on more work."
        else:
            state["clients"] += 2
            state["cash"] += 2800 * state["clients"]
            state["business_value"] += 32000 * state["clients"]
            narration = "The pilot finds its audience. Two new customers sign on, and the extra work puts your process to the test."
        return _business_progress(state, narration, [f"Business value: ${state['business_value']:,}.",
                                                     f"Cash reserve: ${state['cash']:,}."])
    return _result("You look over the ledger. There’s room to investigate a customer’s problem, test an offer, or invest in delivering the work already promised.")


def _business_progress(state, narration, facts):
    if (state["story"]["title"] == "The First Million" and state["business_value"] >= 1_000_000
            and MILLION_DOLLAR_MILESTONE not in state["clues"]):
        _remember(state, MILLION_DOLLAR_MILESTONE)
        facts.append(MILLION_DOLLAR_MILESTONE)
        narration += " The ledger crosses the million-dollar mark. What you do with the business is still up to you."
    return _result(narration, facts)


def _finish_adventure_scene(state, outcome):
    state.update(aftermath=True, status="active", outcome=outcome)
    _remember(state, f"{state['story']['title']}: {outcome}")


def _adventure_aftermath(state, intent):
    hero = state["hero"]
    if intent == "rest":
        max_hp = hero.get("max_hp", 1)
        if "hp" in hero and hero["hp"] < max_hp:
            recovered = min(max_hp - hero["hp"], max(1, max_hp // 2))
            hero["hp"] += recovered
            return _result("With the danger behind you, there’s time to tend your wounds and get back on your feet.",
                           [f"Recovered {recovered} HP."])
        return _result("The pause gives the group time to gather itself. Your next destination is still yours to decide.")
    if intent == "travel":
        if hero.get("hp", 1) <= 0:
            return _result("You’re too badly hurt to get underway. There’s shelter here and time to tend your wounds.")
        if state["story"].get("frame", "overland") == "overland":
            state["story"].update(title="The Road Ahead", location="The Road Ahead",
                                  description="The road opens ahead of you. The group looks to you for the next direction.")
        else:
            state["story"].update(frame="seafaring", title="A New Heading", location="Open Water",
                                  description="Your crew gets underway and waits for you to set its next heading.")
        state.update(aftermath=False, outcome=None, pressure=0, ground=0)
        return _result(state["story"]["description"], ["A new chapter begins."])
    return _result("The immediate danger is over. There’s time to respond to what happened before choosing what comes next.")


def _adventure(state, intent):
    if _in_aftermath(state):
        return _adventure_aftermath(state, intent)
    frame = state["story"].get("frame", "overland")
    nautical = frame != "overland"
    pirates = frame in {"pirates", "pirate-storm"}
    storm = frame in {"storm", "pirate-storm"}
    if intent not in {"fight", "use", "search", "talk", "sneak", "travel"}:
        return _result("You take a breath. The danger is still ahead, and you have time to choose your next move.")
    if intent == "fight" and nautical and not pirates:
        return _result("The crew looks around for a threat. What do you want to challenge or defend against?")
    ability, label = {"fight": ("Might", "Repel the boarding party" if pirates else "Confront the opposition"),
                      "use": ("Agility", "Control the ship" if nautical else "Steady the group"),
                      "search": ("Insight", "Read the pirate deck" if pirates else "Survey the water" if nautical else "Scout the route"),
                      "talk": ("Presence", "Parley across the water" if pirates else "Coordinate with the crew" if nautical else "Negotiate a way past"),
                      "sneak": ("Agility", "Slip past"), "travel": ("Agility", "Find a safer route")}[intent]
    if intent == "fight":
        ability = state["hero"].get("combat", {}).get("ability", "Might")
    modifier = state["hero"].get("abilities", {}).get(ability, 0)
    die = random.randint(1, 20)
    target = 9 + state["pressure"]
    total = die + modifier
    success = total >= target
    roll = {"die": die, "modifier": modifier, "total": total, "target": target, "ability": ability,
            "label": label, "success": success}
    if success:
        state["ground"] += 2 if intent in {"fight", "talk"} else 1
        state["pressure"] = max(0, state["pressure"] - 1)
        if pirates:
            narration = {"fight": "You drive the boarding pirates back as the ships pull apart.",
                         "use": "The crew follows your call. The sail comes under control and you gain room to maneuver.",
                         "search": ("Lightning picks out the pirate crew’s position. You spot a clear line away from their ship." if storm
                                    else "You count the pirate crew at the rail and spot an opening to sail past them."),
                         "talk": "The pirate captain hears your words and signals her crew to wait."}.get(intent, "Your new heading puts more distance between the ships.")
        elif frame == "salvage":
            narration = {"search": "You mark the wreck’s outline and spot a safe spot to run a line down.",
                         "talk": "The crew agrees on the marks and signals before anyone goes below.",
                         "use": "The salvage line steadies, and a piece of recovered cargo rises above the water."}.get(intent, "You guide the crew to a better position over the wreck.")
        elif nautical:
            narration = {"use": "The crew adjusts the sails and brings the ship back onto your chosen course.",
                         "search": "You take a fresh bearing and pick out a channel wide enough for the ship.",
                         "talk": "The crew settles on a course everyone can follow."}.get(intent, "Your new heading takes the ship toward clear water.")
        else:
            narration = {"fight": "You break the opposition’s line and open up a route onward.",
                         "talk": "Your proposal buys a ceasefire and a chance to move through.",
                         "search": "You pick out an overlooked way through and mark it for the group."}.get(intent, "You get the group to safer ground.")
    else:
        state["pressure"] = min(6, state["pressure"] + 1)
        if intent in {"fight", "sneak"} and "hp" in state["hero"]:
            protection = state["hero"].get("combat", {}).get("protection", 0)
            state["hero"]["hp"] = max(0, state["hero"]["hp"] - max(1, 3 - protection))
        narration = {"pirate-storm": "A crosswave throws off your timing. Wood cracks between the ships and the danger rises.",
                     "pirates": "The pirate crew uses the delay to close the gap between your ships.",
                     "storm": "A gust sends the line sliding free. It takes the crew a moment to recover.",
                     "salvage": "The salvage line snags on timber. You stop the lift while the crew works it free.",
                     "seafaring": "The ship drifts off your chosen heading. You’ll need to take a new bearing."}.get(
                         frame, "Your timing is off. The way through narrows and the threat presses closer.")
    facts = [f"Danger: {state['pressure']} out of 6."]
    if state["hero"].get("hp", 1) <= 0:
        outcome = "Your injuries forced a retreat. You reached shelter and need time to recover."
        _finish_adventure_scene(state, outcome)
        narration += " " + outcome
        facts.append(outcome)
    elif state["ground"] >= 5:
        state["ground"] = 5
        outcomes = {"salvage": "The crew finishes the salvage survey safely.",
                    "seafaring": "You complete the passage and mark the route in the ship’s log.",
                    "storm": "The ship reaches clear water and the storm moves on.",
                    "pirate-storm": "The pirate ship falls behind, and you weather the worst of the storm.",
                    "pirates": "The pirate ship breaks off its pursuit."}
        outcome = outcomes.get(frame, "You made it through the danger.")
        _finish_adventure_scene(state, outcome)
        narration += " " + outcome
        facts.append(outcome)
    facts.append(f"Ground gained: {state['ground']} out of 5.")
    return _result(narration, facts, roll)


def resolve(state, action, intent):
    if not is_sfw(action):
        return _result("This story stays PG-13. Try a non-explicit action.")
    if not _can_continue(state):
        return _result("This scene has come to a close.")
    state["turn"] += 1
    if state["story"].get("style") == "open":
        play_mode = state["story"].get("play_mode")
        if play_mode == "life_paths":
            if result := life_paths.resolve(state, action):
                return {**result, "authoritative": True}
        elif play_mode == "free_roam" and (detail := character_profile.edit_free_roam_detail(state["hero"], action)):
            return {**_result(detail, [detail]), "authoritative": True}
        if result := spellbook.resolve(state, action) or spellbook.resolve_check(state, action):
            return {**result, "authoritative": True} if play_mode == "tabletop" else result
        if is_recall(action):
            age = state["hero"].get("profile", {}).get("age")
            if age is not None and CURRENT_AGE.fullmatch(action):
                return _result(f"You are {age} years old.")
            return _result("You can look back through your story journal.")
        if play_mode == "tabletop" and (result := tabletop.resolve(state, action)):
            return {**result, "authoritative": True}
        if play_mode != "life_paths" and (age_update := character_profile.age_up(state["hero"], action)):
            _remember(state, age_update)
            return _result(age_update, [age_update])
        return _result("Your move is recorded. Describe what happens next to continue.")
    if is_recall(action):
        return _result("The person you asked pauses to remember what was said.")
    mode = state["story"]["mode"]
    if state["status"] in FINISHED_SCENES:
        if mode == "adventure":
            _finish_adventure_scene(state, state["outcome"] or "The previous challenge has ended.")
        else:
            if state["outcome"]:
                _remember(state, state["outcome"])
            state.update(status="active", outcome=None)
    if mode == "relationship":
        return _relationship(state, intent)
    if mode == "business":
        return _business(state, action, intent)
    if mode == "adventure":
        return _adventure(state, intent)
    state["progress"] += int(intent in {"search", "talk", "use"})
    narration = {"search": "You pause to take in the scene and notice a detail you could follow.",
                 "talk": "Someone nearby stops to listen. The conversation is open, and you can choose where it goes.",
                 "use": "Your first change takes shape. It gives you something concrete to respond to.",
                 "travel": "You step into a new part of the scene. Something there draws your attention."}.get(
                     intent, "The scene moves ahead. What changes as a result of that choice?")
    return _result(narration, [f"Beats played: {state['turn']}."])
