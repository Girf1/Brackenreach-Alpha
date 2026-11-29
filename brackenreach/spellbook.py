"""Prepared spells and focus for open tabletop campaigns."""

import re

from .game import _check


SPELLS = {
    "wicklight": ("Wicklight", "A small hovering light illuminates a space within reach.", 0),
    "echo-thread": ("Echo Thread", "Send a short whisper to one willing listener you can see.", 0),
    "read-the-reeds": ("Read the Reeds", "Sense the direction of the nearest living plant or stream.", 0),
    "lantern-ward": ("Lantern Ward", "Raise a brief protective glow around one creature within reach.", 1),
    "mend-the-thread": ("Mend the Thread", "Close a small tear in cloth or bind a minor wound.", 1),
    "river-step": ("River Step", "Cross a short stretch of shallow water on a brief bridge of light.", 1),
    "mirror-reed": ("Mirror Reed", "Place a momentary illusion of yourself nearby.", 1),
    "glass-spark": ("Glass Spark", "Send a sharp flash toward one visible target and interrupt its focus.", 1),
    "tanglewake": ("Tanglewake", "Call nearby roots to slow a creature's movement for a moment.", 1),
    "ember-lock": ("Ember Lock", "Seal one small hinged door or box until the ember cools.", 1),
    "hollow-note": ("Hollow Note", "Muffle sounds in a small area for a few breaths.", 1),
}

CLASS_SPELLS = {
    "wizard": ("wicklight", "lantern-ward", "glass-spark", "mirror-reed", "ember-lock"),
    "cleric": ("wicklight", "mend-the-thread", "lantern-ward", "river-step"),
    "ranger": ("read-the-reeds", "tanglewake", "river-step", "hollow-note"),
    "paladin": ("wicklight", "lantern-ward", "mend-the-thread", "glass-spark"),
    "bard": ("echo-thread", "hollow-note", "mirror-reed", "mend-the-thread"),
    "druid": ("read-the-reeds", "tanglewake", "river-step", "mend-the-thread"),
    "sorcerer": ("wicklight", "glass-spark", "ember-lock", "river-step", "mirror-reed"),
    "warlock": ("echo-thread", "mirror-reed", "ember-lock", "hollow-note"),
}

SPECIALTY = {
    "runewright": "ember-lock", "battle-mage": "glass-spark", "veilweaver": "mirror-reed",
    "river-keeper": "river-step", "grave-warden": "lantern-ward", "mire-stalker": "hollow-note",
    "dawn-oath": "mend-the-thread", "lore-singer": "mend-the-thread", "court-jester": "mirror-reed",
    "storm-circle": "river-step", "stone-circle": "mend-the-thread", "river-blood": "river-step",
    "cinder-soul": "ember-lock", "star-spark": "mirror-reed", "ember-pact": "ember-lock",
    "thorn-pact": "hollow-note",
}


def entry(spell_id):
    name, description, cost = SPELLS[spell_id]
    return {"id": spell_id, "name": name, "description": description, "cost": cost}


def catalog():
    return {"spells": {key: entry(key) for key in SPELLS}, "classes": CLASS_SPELLS, "specialties": SPECIALTY}


def prepare(class_id, subclass_id, choices):
    available = CLASS_SPELLS.get(class_id, ())
    if choices is None:
        choices = list(available[:2])
        if choices:
            choices[1] = SPECIALTY.get(subclass_id, choices[1])
    if (not isinstance(choices, list) or len(choices) != min(2, len(available))
            or any(not isinstance(choice, str) or choice not in available for choice in choices)
            or len(set(choices)) != len(choices)):
        raise ValueError("Choose two different spells available to this class.")
    return [entry(choice) for choice in choices]


def start(hero):
    if not hero.get("spellbook"):
        return None
    capacity = 2 if hero.get("class_id") in {"ranger", "paladin"} else 3
    return {"focus": capacity, "max_focus": capacity}


CASTS = tuple((spell_id, re.compile(rf"^(?:i\s+)?cast\s+{re.escape(name)}(?=$|[\s.,!?])", re.I))
              for spell_id, (name, _, _) in SPELLS.items())
ABILITY_CHECK = re.compile(r"^roll\s+(might|agility|insight|presence)(?:\s+dc\s+([0-9]{1,2}))?[.!]?$", re.I)


def resolve(state, action):
    magic = state.get("magic")
    action = action.strip()
    if not magic or action.endswith("?"):
        return None
    if action.rstrip(".!").casefold() == "recover spell focus":
        magic["focus"] = magic["max_focus"]
        narration = "You pause to recover your spell focus."
        facts = ["Spell focus is restored. This move does not heal wounds or resolve other story events."]
    else:
        spell_id = next((key for key, command in CASTS if command.match(action)), None)
        if spell_id is None:
            return None
        spell = entry(spell_id)
        name = spell["name"]
        if spell_id not in {item["id"] for item in state["hero"]["spellbook"]}:
            narration = f"{name} is not prepared. No spell takes effect."
            facts = [narration]
        elif spell["cost"] > magic["focus"]:
            narration = f"You need more spell focus to cast {name}. No spell takes effect."
            facts = [narration]
        else:
            magic["focus"] -= spell["cost"]
            narration = f"You cast {name}. {spell['description']}"
            facts = [f"{name} was cast. Limit its effect to this description: {spell['description']}"]
    facts.append(f"Spell focus: {magic['focus']} / {magic['max_focus']}.")
    return {"narration": narration, "facts": facts, "roll": None}


def resolve_check(state, action):
    abilities = state["hero"].get("abilities")
    command = ABILITY_CHECK.fullmatch(action.strip()) if abilities else None
    if not command:
        return None
    ability, difficulty = command.groups()
    ability = ability.capitalize()
    target = int(difficulty) if difficulty else 12
    if not 5 <= target <= 25:
        narration = "Choose a difficulty from 5 to 25. No roll was made."
        return {"narration": narration, "facts": [narration], "roll": None}
    roll = _check(state, ability, target, f"{ability} check")
    result = "succeeds" if roll["success"] else "falls short"
    narration = f"The {ability} check {result} with {roll['total']} against difficulty {target}."
    return {"narration": narration, "facts": [narration], "roll": roll}
