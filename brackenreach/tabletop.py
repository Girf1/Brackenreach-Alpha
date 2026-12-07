"""Referee uncertain moves in player-authored tabletop campaigns."""

import re

from . import game, story_safety


APPROACHES = (
    ("attack", r"strike|attack|fight|lunge|duel|swing (?:at|my|the)|shoot (?:at|my|the)", None, "Attack", True),
    ("force", r"force|lift|shove|wrestle|break (?:down|open)|push (?:through|open)|pry", "Might", "Overcome an obstacle", True),
    ("evade", r"sneak|slip past|hide|dodge|climb|leap|balance|vault|pick (?:a |the )?lock", "Agility", "Move with precision", True),
    ("read", r"scout|investigate|search|track|decipher|inspect|survey|examine|look for|listen for", "Insight", "Read the situation", False),
    ("influence", r"persuade|convince|negotiate|bluff|bargain|distract|rally|talk (?:my|our) way", "Presence", "Influence the scene", False),
)
ATTEMPT = re.compile(r"^\s*(?:(?P<request>(?:can|could|may) i)\s+|i(?:['’]d like to| want to| will)?\s+)?"
                     r"(?:(?:try|attempt)\s+to\s+)?(?:carefully\s+|quietly\s+)?", re.I)
MOVES = [(key, re.compile(rf"^(?:{verbs})\b", re.I), ability, label, dangerous)
         for key, verbs, ability, label, dangerous in APPROACHES]
REST = re.compile(r"^(?:take (?:a |the )?(?:short |long )?rest|make camp|rest(?: at camp)?)[.!]?$", re.I)
SUGGESTIONS = ["Scout the way ahead", "Negotiate a way through", "Sneak around the obstacle"]
RESOLUTIONS = {
    "attack": ("The opposition gives ground.", "The opposition catches you off balance."),
    "force": ("The obstacle yields to your effort.", "The obstacle holds. It will take a different approach."),
    "evade": ("There’s a moment of clear passage, and you make it through.", "Your footing gives way before you’re clear."),
    "read": ("You spot an opening that was easy to overlook.", "You spend time searching, and the opening slips away."),
    "influence": ("Your words land. The other side gives you room to act.", "The other side holds firm. The pressure rises."),
}


def start(state):
    state["tabletop"] = {"challenge": 1, "progress": 0, "pressure": 0}


def describe(state):
    track = state["tabletop"]
    stats = [
        {"label": "Progress", "value": track["progress"], "max": 3},
        {"label": "Pressure", "value": track["pressure"], "max": 3},
    ]
    if foe := track.get("opposition"):
        stats.append({"label": "Opposition HP", "value": foe["hp"], "max": foe["max_hp"]})
    return {
        "chapter": f"Challenge {track['challenge']}", "location": "At the table",
        "dashboard": {"heading": "Challenge tracker", "stats": stats},
        "suggestions": ["Make camp"] if state["hero"]["hp"] == 0 else [*SUGGESTIONS, "Make camp"],
    }


def resolve(state, action):
    """Return an authoritative result for a committed move, leaving conversation to the narrator."""
    prefix = ATTEMPT.match(action)
    if action.endswith("?") and not prefix["request"]:
        return None
    move = action[prefix.end():].rstrip("?.!")
    hero, track = state["hero"], state["tabletop"]
    if REST.fullmatch(move):
        healing = min(hero["max_hp"] - hero["hp"], max(1, hero["max_hp"] // 2))
        hero["hp"] += healing
        track["pressure"] = max(0, track["pressure"] - 1)
        detail = f"You recover {healing} HP." if healing else "You’re already at full health."
        return {"narration": f"Camp gives you a moment to regroup. {detail}", "roll": None, "facts": [detail]}
    approach = next((entry for entry in MOVES if entry[1].match(move)), None)
    if not approach:
        return None
    if not hero["hp"]:
        return {"narration": "You need time to recover before taking another risk. Make camp when you’re ready.",
                "roll": None, "facts": ["The character is recovering."]}
    key, _, ability, label, dangerous = approach
    ability = ability or hero["combat"]["ability"]
    roll = game._check(state, ability, 10 + track["pressure"], label)
    consequence = RESOLUTIONS[key][0 if roll["success"] else 1]
    if key == "attack" and "opposition" not in track:
        hit_points = 4 + min(6, track["challenge"])
        track["opposition"] = {"hp": hit_points, "max_hp": hit_points}
    if roll["success"]:
        advance = True
        if key == "attack":
            foe = track["opposition"]
            damage = min(foe["hp"], hero["combat"]["damage"])
            foe["hp"] -= damage
            consequence += f" Your {hero['combat']['weapon']} deals {damage} damage."
            advance = foe["hp"] == 0
            if advance:
                del track["opposition"]
                consequence += " The opposition withdraws."
        if advance:
            track["progress"] += 1
        track["pressure"] = max(0, track["pressure"] - 1)
        if track["progress"] == 3:
            completed = track["challenge"]
            track.update(challenge=completed + 1, progress=0, pressure=0)
            track.pop("opposition", None)
            consequence += f" Challenge {completed} is clear. You can choose your next objective."
    else:
        track["pressure"] = min(3, track["pressure"] + 1)
        if dangerous:
            injury = min(hero["hp"], max(1, 3 - hero["combat"]["protection"]))
            hero["hp"] -= injury
            consequence += f" You lose {injury} HP."
            if not hero["hp"]:
                consequence += " You reach shelter and can make camp to recover."
    verdict = "succeeds" if roll["success"] else "falls short"
    attempt = move if len(move) <= 115 else move[:112].rsplit(" ", 1)[0] + "…"
    ruling = f"Your {ability} check {verdict}. {consequence}"
    text = f"“{attempt[0].upper() + attempt[1:]}”\n{ruling}" if story_safety.is_safe_narration(attempt) else ruling
    return {"narration": text, "roll": roll, "facts": [text], "referee": True}
