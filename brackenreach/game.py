"""Rules and authored quest content for Brackenreach's first chapter."""

import random
import re
from typing import NamedTuple


INTENTS = {
    "talk": "Talk or negotiate",
    "search": "Search or inspect",
    "sneak": "Sneak or hide",
    "fight": "Attack or fight",
    "travel": "Travel or move",
    "use": "Use an item",
    "rest": "Rest or recover",
    "other": "Something else",
}

CHAPTER = "The Last Crossing"
ABILITIES = {"Might": 2, "Agility": 2, "Insight": 1, "Presence": 2}
LOCATIONS = {
    "landing": (
        "Ferry Landing",
        "A ferry has drifted back empty. Across the river, the old tollhouse still burns a light.",
    ),
    "reedbank": (
        "The Reedbank",
        "Reeds crowd an old stone towpath. A lantern guard stands between you and the tollhouse.",
    ),
    "tollhouse": (
        "Old Tollhouse",
        "A narrow office overhangs the river. Floodwater taps at the floorboards.",
    ),
}

TOKEN = "Brass ferry token"
KEY = "Iron cell key"
LEDGER = "Tollhouse ledger"
INITIAL_OBJECTIVE = "Find Oren Pike, the missing ferryman."
TOLLHOUSE_OBJECTIVE = "Find a way to free Oren from the tollhouse."
RUSK_STAMINA = 8
TACTICAL_ZONES = {"doorway": "Doorway", "desk": "Writing desk", "cell": "Cell gate"}
ZONE_IDS = tuple(TACTICAL_ZONES)
ZONE_POSITIONS = {zone: index for index, zone in enumerate(ZONE_IDS)}


class TacticalMove(NamedTuple):
    action: str
    label: str
    description: str
    kind: str
    intent: str


TACTICAL_MOVES = {
    "strike": TacticalMove(
        "Strike Warden Rusk", "Strike", "Attack with your equipped weapon. A miss wears Rusk down but leaves an opening.",
        "attack", "fight"),
    "brace": TacticalMove(
        "Brace against Rusk", "Brace", "Reduce damage from Rusk’s response and gain +2 on your next attack.",
        "defend", "fight"),
    "doorway": TacticalMove(
        "Move to the doorway", "Move to doorway", "Step toward the exit. Rusk may follow or swing if you move within his reach.",
        "move", "travel"),
    "desk": TacticalMove(
        "Move behind the writing desk", "Move to desk", "Use the desk as cover. It reduces damage from Rusk’s blows while you stand there.",
        "move", "travel"),
    "cell": TacticalMove(
        "Move to the cell gate", "Move to cell gate", "Close the distance or get space on the far side of the room.",
        "move", "travel"),
    "parley": TacticalMove(
        "Talk to Warden Rusk", "Parley", "Try to settle this with words and leave combat.", "parley", "talk"),
    "retreat": TacticalMove(
        "Retreat to the landing", "Retreat", "Return to the ferry landing. Rusk recovers his stamina and stays on alert.",
        "retreat", "travel"),
}
TACTICAL_COMMANDS = {move.action.casefold(): key for key, move in TACTICAL_MOVES.items()}


def new_game(hero, build=None):
    return {
        "hero": build if build is not None else {
            "name": hero,
            "class": "Wayfarer",
            "level": 1,
            "hp": 12,
            "max_hp": 12,
            "inventory": ["Travel cloak", "Iron short sword"],
            "abilities": ABILITIES.copy(),
        },
        "location": "landing",
        "status": "active",
        "objective": INITIAL_OBJECTIVE,
        "clues": [],
        "outcome": None,
        "crossing_known": False,
        "guard_passed": False,
        "warden_alerted": False,
        "warden_stamina": RUSK_STAMINA,
        "encounter": None,
        "crew_warned": False,
        "rested": False,
        "freed": False,
    }


def opening(state):
    name = state["hero"]["name"]
    return (
        "The evening ferry runs aground at your feet. Its lamp still burns, but nobody steps off. "
        "A bell rope dangles over the water, freshly cut.\n\n"
        f'“{name}!” Mara Fen calls from the landing. '
        "“That’s Oren’s boat. He’d never leave it adrift.” "
        "She catches the gunwale before the current swings it back out. In the distance, a single "
        "amber light burns at the old tollhouse."
    )


def _suggestions(state):
    if state["status"] != "active":
        return []
    location = state["location"]
    if location == "landing":
        return [
            "Talk to Mara about Oren",
            "Search the empty ferry",
            "Travel to the reedbank",
        ] + (["Rest at the brazier"] if _can_rest(state) else [])
    if location == "reedbank":
        if state["guard_passed"]:
            return ["Travel to the tollhouse", "Travel back to the landing"]
        choices = [
            "Talk to the lantern guard",
            "Sneak along the reeds",
            "Fight the guard",
            "Search the towpath",
        ]
        if TOKEN in state["hero"]["inventory"]:
            choices.insert(1, "Use the brass ferry token")
        return choices
    if state.get("encounter"):
        return [TACTICAL_MOVES[move].action for move in _available_tactics(state)]
    if state["freed"]:
        evidence = (
            "Use the ledger to expose Rusk"
            if LEDGER in state["hero"]["inventory"]
            else "Search the tollhouse"
        )
        return [evidence, "Talk to Oren about protecting the crew"]
    if KEY in state["hero"]["inventory"]:
        return ["Use the key to free Oren", "Search the tollhouse", "Travel back to the landing"]
    return [
        "Talk to Warden Rusk",
        "Search the tollhouse",
        "Sneak past the warden",
        "Fight the warden",
        "Travel back to the landing",
    ]


def describe(state):
    location, description = LOCATIONS[state["location"]]
    if state["location"] == "reedbank" and state["guard_passed"]:
        description = "The stone towpath lies clear between the landing and the tollhouse."
    if state["status"] == "complete":
        description = "At dawn, Oren ties up the first relief ferry. People gather on the bank to unload the grain."
    elif state["status"] == "defeated":
        description = "Mara finds you downstream at dawn. The tollhouse light has gone out."
    elif state["freed"]:
        description = "Oren is free, and the river keeps rising. There is time to decide what goes home with you."
    elif state.get("encounter"):
        description = "Rusk blocks the narrow office. The writing desk offers cover between the doorway and the cell gate."
    return {
        "chapter": CHAPTER,
        "location": location,
        "description": description,
        "objective": state["objective"],
        "status": state["status"],
        "hero": state["hero"],
        "clues": state["clues"],
        "outcome": state["outcome"],
        "suggestions": _suggestions(state),
        "encounter": _encounter_view(state),
    }


def _mentions(action, *phrases):
    return any(re.search(rf"\b{re.escape(phrase)}\b", action) for phrase in phrases)


def _result(narration, roll=None, facts=()):
    return {"narration": narration, "roll": roll, "facts": list(facts)}


def _check(state, ability, target, label, bonus=0):
    die = random.randint(1, 20)
    modifier = state["hero"]["abilities"][ability] + bonus
    total = die + modifier
    return {
        "die": die,
        "total": total,
        "modifier": modifier,
        "ability": ability,
        "target": target,
        "success": total >= target,
        "label": label,
    }


def _clue(state, clue):
    if clue not in state["clues"]:
        state["clues"].append(clue)


def _give(state, item):
    if item not in state["hero"]["inventory"]:
        state["hero"]["inventory"].append(item)


def _hurt(state, damage):
    hero = state["hero"]
    hero["hp"] = max(0, hero["hp"] - damage)
    if hero["hp"] > 0:
        return f" You lose {damage} HP."
    state["encounter"] = None
    state["status"] = "defeated"
    state["objective"] = "Your attempt to rescue Oren has ended."
    state["outcome"] = "Swept from the crossing"
    return (
        f" You lose {damage} HP and collapse. Mara's skiff finds you downstream at dawn. "
        "The tollhouse light has gone out."
    )


def _combat_damage(state, damage):
    return max(1, damage - state["hero"].get("combat", {}).get("protection", 0))


def _can_rest(state):
    hero = state["hero"]
    return not state["rested"] and hero["hp"] < hero["max_hp"]


def _rest(state):
    if state["location"] != "landing":
        return _result("The rising water makes this a poor place to rest. Mara has a lit brazier at the landing.")
    if state["rested"]:
        return _result("The brazier is down to ash. Mara has already used the last of her bandages.")
    if not _can_rest(state):
        return _result("You warm your hands at Mara's brazier. You're already at full health.")
    hero = state["hero"]
    healed = min(6, hero["max_hp"] - hero["hp"])
    hero["hp"] += healed
    state["rested"] = True
    return _result(f"Mara cleans your wounds beside the brazier. You recover {healed} HP.")


def _travel(state, action):
    location = state["location"]
    if _mentions(action, "landing", "mara", "village", "home"):
        if location == "landing":
            return _result("You're at the ferry landing already. Mara watches the crossing beside you.")
        if state["freed"]:
            return _result(
                "Oren pauses by the door. “Before we go, will you tell them what Rusk did, "
                "or help me keep the crew out of it?”"
            )
        state["location"] = "landing"
        return _result("You follow the towpath back to the ferry landing. Mara is still by the brazier.")
    if _mentions(action, "reedbank", "reeds", "towpath", "upstream", "tollhouse", "cross", "river", "across"):
        if location == "landing" or (location == "tollhouse" and not _mentions(action, "tollhouse")):
            state["location"] = "reedbank"
            if state["guard_passed"]:
                return _result("You reach the reedbank. The towpath is clear all the way to the tollhouse.")
            return _result(
                "You follow the bank upstream to an old stone towpath. A guard raises a hooded lantern. "
                "“Road's closed. Turn back.”"
            )
        if location == "reedbank" and _mentions(action, "tollhouse", "cross", "across"):
            if state["guard_passed"]:
                state["location"] = "tollhouse"
                return _result("You follow the clear towpath to the tollhouse and step inside.")
            return _result("The lantern guard blocks the towpath. The reeds offer cover if you can get to them.")
        if location == "reedbank":
            return _result("You're at the reedbank. The towpath runs between the landing and the old tollhouse.")
        return _result("You're already inside the tollhouse. The cell door is in the back wall.")
    known = {
        "landing": "The old tollhouse is upstream, beyond the reedbank.",
        "reedbank": "The towpath leads back to the landing or onward to the tollhouse.",
        "tollhouse": "The towpath leads back to the landing.",
    }
    return _result(known[location])


def _landing(state, action, intent):
    if intent == "talk":
        if state["crossing_known"]:
            if state["guard_passed"]:
                return _result("Mara sets a dry blanket by the brazier. “Bring Oren back here when you find him.”")
            if TOKEN in state["hero"]["inventory"]:
                return _result("Mara taps the brass token. “Show the lantern guard this. He used to work the ferry with Oren.”")
            return _result("Mara cups her hands around the flame. “Take the towpath through the reeds. The guard's lantern will show you where it bends.”")
        state["crossing_known"] = True
        clue = "Mara saw Rusk's lantern guard dragging a man toward the old tollhouse."
        _clue(state, clue)
        return _result(
            "“I saw the lantern guard drag someone up the towpath,” Mara says. “Oren did runs for him, "
            "but those orders were supposed to come from Warden Rusk. Tell the guard that Mara sent "
            "you. He used to work the ferry.” She points upstream toward the reedbank.",
            facts=[clue],
        )
    if intent == "search":
        if TOKEN in state["hero"]["inventory"]:
            return _result("You already took Oren's ferry token. The cut bell rope still drips from the gunwale.")
        roll = _check(state, "Insight", 11, "Search the ferry")
        _give(state, TOKEN)
        clue = "Oren's brass token was hidden beneath a ferry bench."
        _clue(state, clue)
        if roll["success"]:
            second_clue = "Boot prints beside the ferry match the guard's route up the towpath."
            _clue(state, second_clue)
            return _result(
                "You pocket Oren's brass ferry token. Fresh mud in the bow bears a boot print, "
                "and its twin is stamped into the towpath heading up through the reeds.",
                roll,
                [clue, second_clue, "The Wayfarer now carries the brass ferry token."],
            )
        return _result(
            "The ferry rocks and a wet shipping slip falls into the river before you can read it. "
            "You still pry Oren's brass token from under the bench and pocket it.",
            roll,
            [clue, "The shipping slip was lost.", "The Wayfarer now carries the brass ferry token."],
        )
    if intent == "sneak":
        if _mentions(action, "boat", "ferry", "vessel"):
            return _result(
                "You ease onto the moored ferry and crouch behind a bench. "
                "The cut bell rope hangs just above the water."
            )
        if _mentions(action, "reedbank", "reeds", "towpath", "tollhouse", "upstream"):
            return _travel(state, "reedbank")
        return _result("You keep low beside the landing's pilings. The path upstream runs toward the reedbank.")
    if intent == "fight":
        return _result("Mara puts her hands up. “Easy. The guard you want is upstream, by the reedbank.”")
    if intent == "use" and TOKEN in state["hero"]["inventory"]:
        return _result("Mara recognizes the token. “Show that to the lantern guard. He'll know it was Oren's.”")
    return _result("The empty ferry bumps the landing. Mara waits by the brazier. The towpath leads upstream.")


def _enter_tollhouse(state, narration, roll=None, facts=()):
    state["location"] = "tollhouse"
    state["guard_passed"] = True
    state["objective"] = TOLLHOUSE_OBJECTIVE
    clue = "Oren is alive behind the tollhouse cell door."
    _clue(state, clue)
    return _result(
        narration + " Inside the tollhouse, Oren calls weakly from behind a bolted cell door. "
        "Warden Rusk stands between you and the key.",
        roll,
        [*facts, clue, "The Wayfarer is inside the tollhouse."],
    )


def _reedbank(state, action, intent):
    if state["guard_passed"]:
        return _result("The guard is gone. You can follow the towpath to the tollhouse or return to the landing.")
    inventory = state["hero"]["inventory"]
    if intent in {"use", "talk"} and TOKEN in inventory and _mentions(action, "token", "brass", "coin"):
        return _enter_tollhouse(
            state,
            "“Only Oren's friends carry that,” the guard says when you show the token. He steps aside.",
            facts=["The ferry token persuaded the guard to let the Wayfarer pass."],
        )
    if intent == "talk":
        if state["crossing_known"]:
            return _enter_tollhouse(
                state, "At Mara's name, the guard lowers his lantern. “Tell her I owe her one.”"
            )
        roll = _check(state, "Presence", 12, "Persuade the lantern guard")
        if roll["success"]:
            return _enter_tollhouse(state, "The guard studies your face, then unhooks the chain across the path.", roll)
        state["warden_alerted"] = True
        return _enter_tollhouse(
            state,
            "The guard refuses and goes to warn Rusk. He leaves the chain hanging loose, and you follow.",
            roll,
            ["Rusk was warned by the guard."],
        )
    if intent == "search":
        clue = "A drainage culvert between the reeds leads beneath the tollhouse stair."
        _clue(state, clue)
        return _result("You spot the mouth of a drainage culvert in the reeds. It will hide a careful approach.", facts=[clue])
    if intent == "sneak":
        found_culvert = any("drainage culvert" in clue for clue in state["clues"])
        roll = _check(state, "Agility", 9 if found_culvert else 12, "Slip past the lantern guard")
        if roll["success"]:
            return _enter_tollhouse(state, "You slip through the reeds and climb the tollhouse steps unseen.", roll)
        state["warden_alerted"] = True
        return _enter_tollhouse(
            state,
            "A reed snaps. The guard rings his bell, but you reach the tollhouse steps before he can catch you.",
            roll,
            ["The bell alerted Rusk."],
        )
    if intent == "fight":
        ability = state["hero"].get("combat", {}).get("ability", "Might")
        roll = _check(state, ability, 12, "Push past the lantern guard")
        if roll["success"]:
            return _enter_tollhouse(state, "You knock the lantern pike aside. The guard retreats along the bank.", roll)
        state["warden_alerted"] = True
        damage = _combat_damage(state, 3)
        narration = "The guard catches you across the ribs. His next swing tangles in the reeds and you break past."
        narration += _hurt(state, damage)
        if state["status"] == "defeated":
            return _result(narration, roll, ["The Wayfarer was defeated on the towpath."])
        return _enter_tollhouse(state, narration, roll, [f"The Wayfarer took {damage} damage. Rusk heard the fight."])
    return _result("The lantern sweeps the towpath. The guard waits for an answer as water rises through the reeds.")


def _get_key(state, narration, roll=None, facts=()):
    _give(state, KEY)
    state["encounter"] = None
    state["objective"] = "Use the iron key to free Oren."
    return _result(narration, roll, [*facts, "The Wayfarer has the iron cell key. Oren is still locked inside."])


def _free_oren(state):
    if KEY not in state["hero"]["inventory"]:
        return _result("The lock holds. Oren points through the bars at the iron key on Rusk's belt.")
    state["freed"] = True
    state["objective"] = "Decide what to do about Warden Rusk."
    clue = "Oren says Rusk diverted the flood-relief grain to pay his crew."
    _clue(state, clue)
    return _result(
        "The iron key turns. Oren leans on your shoulder as the door swings open. “Rusk took the "
        "relief grain to pay his crew. People go hungry either way. If you have the ledger, we can "
        "prove what he did. Or you and I can bring the grain back quietly.”",
        facts=["Oren is free and safe with the Wayfarer.", clue, "The Wayfarer has not made the final decision."],
    )


def _finish(state, expose):
    state["status"] = "complete"
    state["location"] = "landing"
    state["objective"] = "Oren is home. The crossing is open again."
    if expose:
        state["outcome"] = "The Ledger Opened"
        arrival = (
            "The crew is already at the village council when you and Oren arrive with the ledger. "
            if state.get("crew_warned")
            else "At dawn, you and Oren open the ledger before the village council. "
        )
        return _result(
            arrival + "The signed orders are plain. "
            "Rusk gives up the grain and his post. The council holds his pay to cover the crew's wages, "
            "and Oren ties up the first relief ferry as the crowd breaks into cheers.",
            facts=["Oren was rescued.", "The relief grain was returned.", "Rusk lost his post.", "The council paid the crew."],
        )
    state["outcome"] = "A Quiet Crossing"
    _give(state, "Cut ferry bell rope")
    return _result(
        "You help Oren bring back the grain under cover of mist. Rusk agrees to release every sack and "
        "stay off the ferry. The crew keeps their jobs. Mara puts fresh oil in Oren's lantern and hands "
        "you the cut bell rope. “Keep it. So someone remembers what happened here.”",
        facts=[
            "Oren was rescued.",
            "The relief grain was returned quietly.",
            "The crew kept their jobs.",
            "Rusk was not publicly exposed.",
            "Mara gave the Wayfarer the cut ferry bell rope.",
        ],
    )


def _zone_distance(start, finish):
    return abs(ZONE_POSITIONS[start] - ZONE_POSITIONS[finish])


def _weapon_reach(state):
    shape = state["hero"].get("equipment", {}).get("weapon", {}).get("look")
    return {"bow": 2, "staff": 1, "spear": 1}.get(shape, 0)


def _available_tactics(state):
    battle = state["encounter"]
    zone = battle["hero_zone"]
    moves = []
    if _zone_distance(zone, battle["foe_zone"]) <= _weapon_reach(state):
        moves.append("strike")
    if not battle["prepared"]:
        moves.append("brace")
    moves.extend(target for target in ZONE_IDS if _zone_distance(zone, target) == 1)
    return [*moves, "parley", "retreat"]


def _heavy_swing(battle):
    return battle["round"] % 2 == 0


def _encounter_view(state):
    battle = state.get("encounter")
    if not battle or state["location"] != "tollhouse" or state["status"] != "active":
        return None
    if battle["hero_zone"] != battle["foe_zone"]:
        stance = "Rusk is closing the distance."
    elif _heavy_swing(battle):
        stance = "Rusk draws back for a heavy swing."
    else:
        stance = "Rusk raises his cudgel for a quick blow."
    return {
        "name": "Warden Rusk",
        "round": battle["round"],
        "stamina": state["warden_stamina"],
        "max_stamina": RUSK_STAMINA,
        "hero_zone": battle["hero_zone"],
        "foe_zone": battle["foe_zone"],
        "zones": [{"id": zone, "label": label} for zone, label in TACTICAL_ZONES.items()],
        "moves": [TACTICAL_MOVES[key]._asdict() for key in _available_tactics(state)],
        "stance": stance,
        "prepared": battle["prepared"],
        "reach": _weapon_reach(state),
    }


def tactic_intent(state, action):
    """Return an intent only for an exact, currently offered tactical move."""
    if not state.get("encounter") or state["location"] != "tollhouse" or state["status"] != "active":
        return None
    command = TACTICAL_COMMANDS.get(action.strip().casefold())
    if command not in _available_tactics(state):
        return None
    return TACTICAL_MOVES[command].intent


def exact_tactic(state, action):
    return tactic_intent(state, action) is not None


def _pressure(state, outcome, bracing=False):
    battle = state["encounter"]
    enemy, hero = ZONE_POSITIONS[battle["foe_zone"]], ZONE_POSITIONS[battle["hero_zone"]]
    if enemy != hero:
        battle["foe_zone"] = ZONE_IDS[enemy + (1 if hero > enemy else -1)]
        place = TACTICAL_ZONES[battle["foe_zone"]].lower()
        reply = f"Rusk follows you to the {place}, lifting his cudgel."
        facts = [f"Rusk moved to the {place}."]
    else:
        heavy = _heavy_swing(battle)
        damage = _combat_damage(state, 5 if heavy else 4)
        cover = 1 if battle["hero_zone"] == "desk" else 0
        damage = max(0, damage - (3 if bracing else 0) - cover)
        if damage:
            blow = "a heavy blow" if heavy else "a quick blow"
            reply = f"Rusk lands {blow}." + _hurt(state, damage)
            facts = [f"The Wayfarer took {damage} damage."]
        else:
            reply = "You check Rusk's swing and take no damage."
            facts = ["Rusk's swing cost the Wayfarer no HP."]
    battle["round"] += 1
    return _result(outcome["narration"] + " " + reply, outcome["roll"], [*outcome["facts"], *facts])


def _strike_warden(state):
    battle = state["encounter"]
    if _zone_distance(battle["hero_zone"], battle["foe_zone"]) > _weapon_reach(state):
        place = TACTICAL_ZONES[battle["foe_zone"]].lower()
        return _result(f"Rusk is out of reach at the {place}. Move closer before you strike.")

    weapon = state["hero"].get("combat", {})
    bonus = 2 if battle["prepared"] else 0
    roll = _check(state, weapon.get("ability", "Might"), 13 if state["warden_alerted"] else 11, "Strike Warden Rusk", bonus)
    if bonus:
        roll["bonus"] = bonus
    battle["prepared"] = False
    hit = weapon.get("damage", 5)
    effort = hit if roll["success"] else max(1, hit // 2)
    state["warden_stamina"] = max(0, state["warden_stamina"] - effort)
    if state["warden_stamina"] == 0:
        return _get_key(
            state, "Rusk has nothing left. He drops his cudgel and slides the cell key across the boards.",
            roll, ["Rusk surrendered and gave up the key."],
        )
    if not roll["success"]:
        return _pressure(state, _result("You miss, but Rusk stumbles as he slips past your attack.", roll, ["Rusk tires."]))

    enemy, hero = ZONE_POSITIONS[battle["foe_zone"]], ZONE_POSITIONS[battle["hero_zone"]]
    recoil = enemy - 1 if enemy <= hero else enemy + 1
    battle["round"] += 1
    if 0 <= recoil < len(ZONE_IDS):
        battle["foe_zone"] = ZONE_IDS[recoil]
        place = TACTICAL_ZONES[battle["foe_zone"]].lower()
        return _result(f"Your blow sends Rusk reeling toward the {place}.", roll, [f"Rusk fell back to the {place}."])
    return _result("Rusk reels against the wall. Your attack interrupts his swing.", roll, ["The Wayfarer stopped Rusk's attack."])


def _move_in_encounter(state, target):
    battle = state["encounter"]
    position = battle["hero_zone"]
    if target == position:
        return _result(f"You're already at the {TACTICAL_ZONES[target].lower()}.")
    if _zone_distance(position, target) > 1:
        return _result("The writing desk blocks the way. Move there first.")
    battle["hero_zone"] = target
    place = TACTICAL_ZONES[target].lower()
    narration = "You duck behind the writing desk." if target == "desk" else f"You step toward the {place}."
    return _pressure(state, _result(narration, facts=[f"The Wayfarer moved to the {place}."]))


def _brace_in_encounter(state):
    battle = state["encounter"]
    if battle["prepared"]:
        return _result("You're already braced. Hold your ground and look for an opening to strike.")
    battle["prepared"] = True
    return _pressure(state, _result("You plant your feet and set your guard."), bracing=True)


def _retreat_from_encounter(state):
    state.update(location="landing", encounter=None, warden_alerted=True,
                 warden_stamina=RUSK_STAMINA, objective=TOLLHOUSE_OBJECTIVE)
    return _result("You back out of the room and return to Mara at the landing. Rusk stays by the cell door and catches his breath.",
                   facts=["The Wayfarer retreated to the landing.", "Rusk recovered his stamina and stays wary."])


def _fight_warden(state):
    state["encounter"] = {"round": 1, "hero_zone": "cell", "foe_zone": "cell", "prepared": False}
    state["objective"] = "Get the cell key from Rusk."
    return _strike_warden(state)


def _resolve_encounter(state, action, intent):
    command = TACTICAL_COMMANDS.get(action.strip())
    if command == "retreat":
        return _retreat_from_encounter(state)
    if command in ZONE_POSITIONS:
        return _move_in_encounter(state, command)
    if intent == "travel":
        if _mentions(action, "landing", "mara", "village", "home"):
            return _retreat_from_encounter(state)
        for zone, label in TACTICAL_ZONES.items():
            if _mentions(action, zone, label.lower()):
                return _move_in_encounter(state, zone)
        if _mentions(action, "retreat", "withdraw", "disengage", "fall back"):
            return _retreat_from_encounter(state)
    if command == "parley":
        return _tollhouse(state, action, "talk")
    guard_action = _mentions(action, "brace", "block", "defend", "guard up", "parry") or (
        _mentions(action, "guard") and _mentions(action, "raise", "set", "hold")
    )
    if command == "brace" or (intent == "fight" and guard_action):
        return _brace_in_encounter(state)
    if command == "strike" or intent == "fight":
        return _strike_warden(state)
    if intent in {"talk", "sneak", "use"}:
        return _tollhouse(state, action, intent)
    if intent == "search":
        outcome = _tollhouse(state, action, intent)
        return _pressure(state, outcome) if outcome["roll"] else outcome
    return _result("Rusk keeps his cudgel up. Move, brace, strike, or try talking him down.")


def _tollhouse(state, action, intent):
    inventory = state["hero"]["inventory"]
    if intent == "search":
        if LEDGER in inventory:
            return _result("You already have the ledger. The desk holds only wet scraps of paper.")
        roll = _check(state, "Insight", 11, "Find evidence in the tollhouse")
        if not roll["success"]:
            state["warden_alerted"] = True
        _give(state, LEDGER)
        clue = "Rusk's signed ledger tracks relief grain diverted from Brackenreach."
        _clue(state, clue)
        narration = "You pull a ledger out of the desk. Rusk's signature sits beneath a list of diverted grain sacks."
        if not roll["success"] and not state["freed"]:
            narration = "A drawer sticks, then opens with a crack. Rusk hears it, but you pocket the signed ledger."
        return _result(narration, roll, [clue, "The Wayfarer has the tollhouse ledger."])
    if state["freed"]:
        if intent in {"use", "talk"} and _mentions(action, "ledger", "expose", "report", "council", "evidence"):
            if LEDGER not in inventory:
                return _result("Oren wants something the council can hold in its hands. Try searching Rusk's desk.")
            return _finish(state, expose=True)
        if intent in {"talk", "use"} and _mentions(action, "protecting", "protect", "quiet", "quietly", "crew", "mercy"):
            return _finish(state, expose=False)
        return _result("Oren looks at the rising water. “We should decide whether to take this to the council or bring the grain back quietly.”")
    if intent == "use" and (
        _mentions(action, "key", "unlock")
        or (_mentions(action, "free", "release", "open") and _mentions(action, "oren", "cell", "door"))
    ):
        return _free_oren(state)
    if KEY in inventory:
        return _result("The iron cell key is in your hand. Behind the bars, Oren waits for you to turn it.")
    if intent == "use" and LEDGER in inventory and _mentions(action, "ledger", "evidence"):
        return _get_key(
            state,
            "You lay the ledger open on the desk. Rusk recognizes his own signature. "
            "“Get him out first,” he says, and sets his key beside the ledger.",
            facts=["The ledger persuaded Rusk to give up the cell key."],
        )
    if intent == "talk":
        if _mentions(action, "oren") and not _mentions(action, "warden", "rusk"):
            return _result("“Try Rusk,” Oren whispers through the bars. “He thinks the ledger will ruin his crew.”")
        roll = None
        if LEDGER not in inventory:
            roll = _check(state, "Presence", 12 if state["warden_alerted"] else 10, "Negotiate with Warden Rusk")
        narration = (
            "Rusk's shoulders drop. “The council hasn't paid my people in months. I moved the grain "
            "to cover wages, and Oren saw. Get him clear of the water.” He tosses you his key."
        )
        facts = ["Rusk admitted diverting grain to pay his crew."]
        if roll and not roll["success"]:
            state["crew_warned"] = True
            narration = (
                "Rusk admits he moved the grain to pay the crew. He looks down at the rising water "
                "and slides you the key. “Get Oren clear of the water.” He calls upstairs for a runner. "
                "“Warn the crew. If the ledger goes to council, they should get to speak.”"
            )
            facts.append("Rusk sent a runner to warn his crew that the ledger could reach the council.")
        return _get_key(state, narration, roll, facts)
    if intent == "sneak":
        roll = _check(state, "Agility", 14 if state["warden_alerted"] else 11, "Lift Rusk's key")
        if roll["success"]:
            return _get_key(state, "You tip the lantern shade and palm the cell key while Rusk reaches for it.", roll)
        narration = (
            "Rusk catches your sleeve. You twist free with the key in your fist, scraping your arm "
            "against the door hinge." + _hurt(state, 3)
        )
        if state["status"] == "defeated":
            return _result(narration, roll, ["The Wayfarer was defeated in the tollhouse."])
        return _get_key(state, narration, roll, ["The Wayfarer lost 3 HP."])
    if intent == "fight":
        return _fight_warden(state)
    return _result("Oren is behind the cell door. Rusk wears the key at his belt. A swollen desk drawer hangs ajar.")


def resolve(state, action, intent):
    """Advance the quest once and report the public consequences of the turn."""
    if state["status"] != "active":
        return _result("This chapter has ended.")
    action = action.casefold().replace("’", "'")
    if state["location"] == "tollhouse" and state.get("encounter"):
        return _resolve_encounter(state, action, intent)
    command = TACTICAL_COMMANDS.get(action.strip())
    if command and command != "parley":
        return _result("That move is available during the tollhouse fight.")
    if intent == "rest":
        return _rest(state)
    if intent == "travel":
        return _travel(state, action)
    handlers = {"landing": _landing, "reedbank": _reedbank, "tollhouse": _tollhouse}
    return handlers[state["location"]](state, action, intent)
