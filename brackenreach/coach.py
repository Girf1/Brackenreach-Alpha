"""Read-only advice and table banter drawn from the visible campaign state."""


TOPICS = {
    "hint": ("hint", "help", "another hint", "give me a hint", "what should i do next",
             "what can i do", "what can i do here", "what now", "where should i go",
             "where should i go next", "what are my options", "suggest a move"),
    "rules": ("rules", "how do i play", "how do dice work", "how does a roll work",
              "how do ability checks work", "what is a d20", "what does success mean"),
    "character": ("character", "my character", "who am i", "what are my stats", "show my character",
                  "what are my abilities", "what is my class", "what is my subclass"),
    "quest": ("quest", "my quest", "what is my quest", "what's my quest", "what is my objective",
              "what's the objective", "what am i looking for", "where am i"),
    "equipment": ("equipment", "inventory", "what am i carrying", "what gear do i have",
                  "what is in my inventory", "what's in my inventory", "show my equipment"),
    "recap": ("recap", "what happened", "what has happened so far", "summarize the quest",
              "what have we learned", "what clues do i have", "what do we know", "show my clues"),
    "banter": ("banter", "tease me", "joke", "tell me a game joke", "how bad are my dice",
               "roast my dice", "roast my roll"),
    "stealth": ("stealth", "how does stealth work", "how do i sneak", "what helps me sneak"),
    "combat": ("combat", "how does combat work", "how do i fight", "how do weapons work",
               "how does armor work"),
    "rest": ("rest", "how do i heal", "how do i recover hp", "how can i rest", "how does resting work"),
    "negotiation": ("negotiation", "how do i negotiate", "how does persuasion work", "how do i persuade"),
}

TOPIC_FOR_TEXT = {phrase: topic for topic, phrases in TOPICS.items() for phrase in phrases}

RULES = {
    "rules": "A check adds your ability modifier to a d20 roll. Meet or beat the target to succeed. "
             "A miss can change the scene and still move the quest forward.",
    "stealth": "Sneaking uses Agility. Cover and information about an approach can make a check easier. "
               "A missed check can alert someone even if you get past them.",
    "combat": "A fight uses the ability shown on your weapon. Your weapon also sets damage, and equipped "
               "protection can soften a hit. Keep an eye on your hit points.",
    "rest": "You can recover hit points at Mara's brazier on the ferry landing. "
            "She has supplies for one recovery in this chapter.",
    "negotiation": "Talking usually relies on Presence. A useful item or something you learned can sometimes "
                   "get you through without a roll.",
}

MISS_LINES = (
    "The die has mistaken dramatic tension for a full-time job.",
    "A bold choice. The die, unfortunately, also made one.",
    "You brought a plan. The die brought notes.",
    "The die gave your plan a very small number and a very big opinion.",
)

SUCCESS_LINES = (
    "Look at you making the dice work for a living.",
    "Nicely done. Try not to let the d20 hear all this applause.",
    "You made that look easy. The dice would like credit anyway.",
)

TURN_LINES = {
    "talk": "Look at you solving problems without making your sword do all the talking.",
    "search": "You're giving the furniture a level of scrutiny it was never built for.",
    "sneak": "Quietly done. I'll keep my applause to myself.",
    "fight": "An unusually direct way to open negotiations.",
    "travel": "You're making excellent time for someone following a very suspicious light.",
    "use": "You brought something useful. The river will have to improvise.",
    "rest": "Even legends have to sit down occasionally.",
}


def _next_moves(view, turn=None):
    """Prioritize visible routes using only things the player already knows."""
    if view["status"] != "active":
        return []
    if view.get("story"):
        return list(dict.fromkeys(view["suggestions"]))[:3]
    if view.get("encounter"):
        return _encounter_moves(view, turn or {})
    choices = list(dict.fromkeys(view["suggestions"]))
    if not choices:
        return []
    turn = turn or {}
    hero = view["hero"]
    items = set(hero["inventory"])
    clues = tuple(clue.casefold() for clue in view.get("clues", ()))
    hurt = hero["hp"] * 2 <= hero["max_hp"]
    missed_fight = turn.get("intent") == "fight" and (turn.get("roll") or {}).get("success") is False

    priorities = [choice for choice in choices if choice.startswith(("Use the key", "Use the brass ferry token"))]
    if hurt:
        priorities += [choice for choice in choices if choice.startswith(("Rest", "Travel back"))]
    if missed_fight:
        priorities += [choice for choice in choices if choice.startswith("Talk")]
    if any("drainage culvert" in clue for clue in clues):
        priorities += [choice for choice in choices if choice.startswith("Sneak")]

    if view["location"] == "Ferry Landing" and "Brass ferry token" in items:
        choices = [choice for choice in choices if choice != "Search the empty ferry"]
    if view["location"] == "Ferry Landing" and any(clue.startswith("mara saw") for clue in clues):
        choices = [choice for choice in choices if choice != "Talk to Mara about Oren"]
    if "Tollhouse ledger" in items:
        choices = [choice for choice in choices if choice != "Search the tollhouse"]
    if view["location"] in {"The Reedbank", "Old Tollhouse"}:
        abilities = hero["abilities"]
        attack = hero.get("combat", {}).get("ability", "Might")
        scores = {"Talk": abilities["Presence"], "Search": abilities["Insight"],
                  "Sneak": abilities["Agility"], "Fight": abilities[attack] - 1}
        choices.sort(key=lambda choice: scores.get(choice.split()[0], -10), reverse=True)
    return list(dict.fromkeys([*priorities, *choices]))[:3]


def _encounter_moves(view, turn):
    battle = view["encounter"]
    hero = view["hero"]
    moves = battle["moves"]
    targets = {move["kind"]: move["action"] for move in moves if move["kind"] != "move"}
    positions = {zone["id"]: index for index, zone in enumerate(battle["zones"])}
    position = positions[battle["hero_zone"]]
    foe = positions[battle["foe_zone"]]
    movement = [move["action"] for move in moves if move["kind"] == "move"]
    if len(movement) == 2 and foe > position:
        movement.reverse()

    priorities = []
    if hero["hp"] * 2 <= hero["max_hp"]:
        priorities += [targets.get("parley"), targets.get("retreat")]
    if (turn.get("roll") or {}).get("success") is False:
        priorities.append(targets.get("defend"))
    priorities += [targets.get("attack"), *movement, targets.get("defend")]
    return [action for action in dict.fromkeys([*priorities, *(move["action"] for move in moves)]) if action][:3]


def _banter(view, turn):
    if view.get("story"):
        if not turn:
            return "You set the scene. I’ll see what the scene has to say about it."
        if not turn.get("roll"):
            return "Every plan sounds tidy before the other characters hear about it."
    if view["status"] == "defeated":
        return "The river won this round. Even the d20 knows when to stop talking."
    if view["status"] == "complete":
        return "Quest complete. The dice are already telling everyone it was their idea."
    if not turn or not turn.get("intent"):
        return "Welcome to Brackenreach. The fog has a better poker face than either of us."
    roll = turn.get("roll") or {}
    if roll.get("success") is False:
        return MISS_LINES[(turn.get("id") or roll.get("die") or 0) % len(MISS_LINES)]
    if roll.get("success") is True:
        return SUCCESS_LINES[(turn.get("id") or roll.get("die") or 0) % len(SUCCESS_LINES)]
    if turn["intent"] == "other" or (turn.get("confidence") or 0) < 0.30:
        return "I asked the dice to interpret that. They claimed they only do numbers. Try naming a move and a target."
    return TURN_LINES.get(turn["intent"], "")


def guide(view, turn=None, tone="playful"):
    """Provide updated moves and optional banter without accepting free-form commands."""
    return {
        "suggestions": _next_moves(view, turn),
        "banter": _banter(view, turn) if tone == "playful" else "",
    }


def _topic(text):
    if not isinstance(text, str) or len(text) > 160:
        return None
    cleaned = " ".join(text.casefold().replace("’", "'").strip().split()).rstrip(".?!").rstrip()
    return TOPIC_FOR_TEXT.get(cleaned)


def _reply(view, topic, suggestions):
    if view.get("story"):
        if topic == "character":
            return f"You’re playing {view['hero']['name']} in {view['chapter']}."
        if topic in {"rules", "combat", "stealth", "rest", "negotiation"}:
            if view.get("play_mode") == "life_paths":
                return "Pick how to spend your time this year. Advance one year when you’re ready to see what follows."
            if view.get("play_mode") == "tabletop":
                return ("The narrator sets the scene. Describe a risky attempt and the referee rolls against the "
                        "challenge. Three advances clear it. Make camp to recover HP and ease the pressure.")
            if view["story"]["mode"] == "adventure":
                return "Describe what you try. Risky actions may use a d20 and your character’s relevant ability."
            return "Describe what you say or do. The panel beside the story tracks the consequences of your choices."
        if topic == "equipment" and view["story"]["mode"] != "adventure":
            return "Follow the details in the scene and the story panel for the resources you can use."
    if topic == "combat" and view.get("encounter"):
        return ("Your weapon determines how far you can strike. Moving costs a turn. The desk offers cover, and "
                "bracing reduces an incoming blow and gives your next attack +2. " + view["encounter"]["stance"])
    if topic in RULES:
        return RULES[topic]
    if topic == "hint":
        if suggestions:
            return f"A good next move here is “{suggestions[0]}.”"
        if view.get("story") and view["status"] == "active":
            return "Describe what you want to try, or ask someone in the scene a question."
        return "Your chapter has ended. Open another campaign to start a new adventure."
    if topic == "character":
        hero = view["hero"]
        abilities = ", ".join(f"{key} {value:+d}" for key, value in hero["abilities"].items())
        ancestry = f" {hero['race']}" if hero.get("race") else ""
        specialty = f" ({hero['subclass']})" if hero.get("subclass") else ""
        return f"You play a level {hero['level']}{ancestry} {hero['class']}{specialty} with " \
               f"{hero['hp']} of {hero['max_hp']} HP. {abilities}."
    if topic == "quest":
        return f"{view['location']}. {view['objective']}"
    if topic == "equipment":
        items = view["hero"]["inventory"]
        return f"You're carrying {', '.join(items)}." if items else "Your pack is empty."
    if topic == "banter":
        return "You have a brave heart, a twelve-sided plan, and a twenty-sided liability."
    clues = view.get("clues", ())
    if clues:
        return "Here’s what you’ve learned. " + " ".join(clues)
    return f"{view['description']} You haven’t recorded any clues yet."


def answer(view, topic):
    """Answer recognized game questions through fixed, local handlers."""
    topic = _topic(topic)
    if topic is None:
        return {"answer": "I can help with this quest, your character, equipment, and game rules.",
                "suggestions": [], "in_scope": False}
    suggestions = _next_moves(view) if topic in {"hint", "quest", "recap"} else []
    return {"answer": _reply(view, topic, suggestions), "suggestions": suggestions, "in_scope": True}
