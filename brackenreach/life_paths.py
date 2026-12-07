"""The Life Paths calendar, household and working life. All changes live in the campaign save."""

import re

from . import character_profile


YEAR = "Advance one year"
STUDY = "Practice a skill"
CONNECT = "Spend time together"
REST = "Make time to rest"
APPLY = "Apply for work"
SHIFT = "Take a paid shift"
RETIRE = "Retire from work"
COURSE = "Enroll in a course"
CAREGIVE = "Welcome a child"
MEET = "Meet an adult neighbor"
PARTNER = "Talk about becoming partners"
SEPARATE = "End the partnership"
RENT = "Rent a place of my own"
BUY = "Buy a home"
MOVE = "Leave my rented place"
SELL = "Sell my home"
PROMOTE = "Seek a promotion"
MENTOR = "Become a mentor"
HOME_PRICE = 6000
RENT_DEPOSIT = 300
ANNUAL_RENT = 120
ANNUAL_UPKEEP = 40
COMMITMENTS = 3
STAGE_AGES = {"child": 8, "teen": 15, "adult": 25, "elder": 70}
MILESTONES = {
    5: "School-age projects open up.",
    13: "Teen projects and independent study open up.",
    16: "You can take paid shifts or apply for part-time work.",
    18: "Full-time work, further training and caregiving are available.",
    65: "You can keep working or choose to retire.",
}
# An opportunity has an explicit action and two lasting effects. Leaving it open is a valid choice.
OPPORTUNITIES = {
    "early": (("Try a new sound", "A little tune becomes familiar.", "learning", "wellbeing"),
              ("Play a counting game", "The rhythm of a counting game starts to stick.", "learning", "bonds")),
    "school": (("Join a book swap", "Trading a favorite book starts a conversation.", "learning", "bonds"),
               ("Grow a window garden", "The first leaves reward a week of careful tending.", "learning", "wellbeing")),
    "teen": (("Help at a repair table", "Working beside a volunteer teaches you how to mend something.", "learning", "bonds"),
             ("Make a small zine", "A folded sheet turns into a first issue you can share.", "learning", "wellbeing")),
    "adult": (("Host a shared supper", "There is time around the table for a second conversation.", "bonds", "wellbeing"),
              ("Take a workshop", "You leave the session with a technique you can use again.", "learning", "wellbeing"),
              ("Organize a tool swap", "A spare tool and a little know-how find a new home.", "bonds", "learning")),
    "elder": (("Record a local history", "A conversation becomes a record someone else can keep.", "bonds", "learning"),
              ("Trade skills with a neighbor", "Both of you leave with something new to try.", "learning", "bonds")),
}
MONEY = re.compile(r"(?:\$|USD\s+)(\d{1,3}(?:,\d{3})+|\d{1,9})(?:\.00)?(?:\s+(?:cash|in (?:cash|savings)))?", re.I)
NAME = re.compile(r"[^\W\d_]+(?:[’' -][^\W\d_]+){0,3}", re.UNICODE)
COMMANDS = {
    "age up": YEAR, "next year": YEAR, "age up one year": YEAR, "skip ahead one year": YEAR,
    "study": STUDY, "study a skill": STUDY, "take a class": STUDY,
    "get a job": APPLY, "find a job": APPLY, "work a shift": SHIFT,
    "rest": REST, "visit family": CONNECT, "retire": RETIRE, "take a course": COURSE,
}
QUESTIONS = {
    "how old am i": "Age", "what is my age": "Age", "how much money do i have": "Savings",
    "what are my savings": "Savings", "how am i feeling": "Wellbeing", "what is my job": "Work",
    "where do i work": "Work", "how is my education going": "Education", "who do i know": "Connections",
    "how much time do i have left this year": "Commitments left",
    "where do i live": "Housing", "am i in a partnership": "Partnership",
}


def start(state):
    if "life_paths" in state:
        return state
    hero = state["hero"]
    profile = hero.setdefault("profile", {})
    age = profile.get("age", STAGE_AGES.get(profile.get("life_stage"), 18))
    _set_age(hero, age)
    resources = re.split(r"\s+(?:and|plus)\s+", profile.get("starting_resources", "").strip(), flags=re.I)
    amounts = [int(match[1].replace(",", "")) for item in resources if (match := MONEY.fullmatch(item))]
    state["life_paths"] = {
        "savings": sum(amounts),
        "learning": 0, "wellbeing": 65, "bonds": 35 if profile.get("ties") else 15,
        "job": "", "experience": 0, "pension": 0, "connections": {}, "children": 0, "dependents_since": [],
        "neighbor": "", "partnership": False, "home": "", "rank": 0, "mentoring": False,
        "commitments": COMMITMENTS, "opportunity_taken": False,
    }
    return state


def _set_age(hero, age):
    stage = character_profile.stage_for_age(age)
    hero["profile"].update(age=age, life_stage=stage)
    hero.setdefault("visual", {})["life_stage"] = stage


def _opportunity(age):
    group = "early" if age < 5 else "school" if age < 13 else character_profile.stage_for_age(age)
    choices = OPPORTUNITIES[group]
    return choices[age % len(choices)]


def _education(points):
    if points >= 18:
        return "Advanced training"
    return "Practical certificate" if points >= 6 else "Building skills"


def _work(life):
    if life["job"]:
        return ("", "Senior ", "Lead ")[life["rank"]] + life["job"]
    return "Retired" if life["pension"] else "No paid position"


def _pay(life, age):
    # Disposable income after ordinary expenses, in fictional dollars.
    base = 180 if age < 18 else 750
    return (base + 25 * min(16, life["experience"]) + 100 * (life["learning"] >= 6)
            + 150 * (life["learning"] >= 18) + life["rank"] * 350)


def _connections(state):
    life = state["life_paths"]
    labels = list(life["connections"].values())
    recent = [entry["name"] for entry in labels[-3:]]
    if len(labels) > 3:
        recent.append(f"{len(labels) - 3} others")
    if life["children"]:
        recent.append(f"Children in the family: {life['children']}")
    if ties := state["hero"]["profile"].get("ties"):
        recent.insert(0, ties)
    return ", ".join(recent) or "Open circle"


def _ledger(state):
    life = state["life_paths"]
    profile = state["hero"]["profile"]
    housing = {"": "Starting household", "rented": f"Rented place · ${ANNUAL_RENT} yearly",
               "owned": f"Owned home · ${HOME_PRICE:,} equity, ${ANNUAL_UPKEEP} yearly"}
    ledger = {"Age": profile["age"], "Commitments left": life["commitments"],
            "Savings": f"${life['savings']:,}", "Housing": housing[life["home"]], "Work": _work(life),
            "Education": f"{_education(life['learning'])} ({life['learning']} learning points)",
            "Wellbeing": life["wellbeing"], "Support": life["bonds"], "Connections": _connections(state)}
    if life["neighbor"]:
        ledger["Partnership"] = life["neighbor"] if life["partnership"] else "Independent"
    if life.get("housing_owed"):
        ledger["Housing balance due"] = f"${life['housing_owed']:,}"
    if life["mentoring"]:
        ledger["Community role"] = "Mentor"
    return ledger


def _action_groups(state):
    life = state["life_paths"]
    age = state["hero"]["profile"]["age"]
    if not life["commitments"]:
        return []
    work = [STUDY]
    if age >= 16:
        if not life["job"]:
            work.append(APPLY)
        work.append(SHIFT)
        if life["job"] and _promotion_ready(life):
            work.append(PROMOTE)
    if age >= 65 and life["job"]:
        work.append(RETIRE)
    if age >= 13 and life["savings"] >= _tuition(age) and life["learning"] < 100:
        work.append(COURSE)
    people = [CONNECT]
    home = []
    if age >= 18:
        if life["neighbor"]:
            people.append(f"Spend time with {life['neighbor']}")
            if life["partnership"]:
                people.append(SEPARATE)
            elif life["connections"][life["neighbor"].casefold()]["visits"] >= 3:
                people.append(PARTNER)
        else:
            people.append(MEET)
        if not life["dependents_since"] or life["dependents_since"][-1] < age:
            people.append(CAREGIVE)
        home = ["Review housing options"]
        if life["home"] == "owned":
            home.append(SELL)
        elif life["home"] == "rented":
            home.append(MOVE)
            if life["savings"] + RENT_DEPOSIT >= HOME_PRICE:
                home.append(BUY)
        else:
            if life["savings"] >= RENT_DEPOSIT:
                home.append(RENT)
            if life["savings"] >= HOME_PRICE:
                home.append(BUY)
    if age >= 65 and not life["mentoring"]:
        people.append(MENTOR)
    groups = [("Work and learning", work), ("People and wellbeing", [*people, REST]), ("Housing", home)]
    return [{"label": label, "actions": actions} for label, actions in groups if actions]


def _suggestions(state):
    life = state["life_paths"]
    if not life["commitments"] or life["opportunity_taken"]:
        return [YEAR]
    return [_opportunity(state["hero"]["profile"]["age"])[0], YEAR]


def opening(state):
    profile = state["hero"]["profile"]
    return (f"{state['hero']['name']} begins at age {profile['age']}. "
            f"This year's invitation is “{_opportunity(profile['age'])[0]}.” "
            "Choose how to spend your time. The calendar moves when you advance a year.")


def describe(state):
    profile = state["hero"]["profile"]
    age = profile["age"]
    route = state["story"]
    ledger = _ledger(state)
    stats = [{"label": label, "value": value} for label, value in ledger.items()]
    for stat in stats:
        if stat["label"] in {"Wellbeing", "Support"}:
            stat["max"] = 100
    opportunity = _opportunity(age)[0]
    life = state["life_paths"]
    if life["opportunity_taken"]:
        description = f"This year's opportunity is in your journal. {life['commitments']} commitments left."
    elif life["commitments"]:
        description = f"This year's opportunity: {opportunity}."
    else:
        description = "Your calendar is full. You can keep playing this year or turn the page."
    return {"chapter": f"Age {age}", "location": character_profile.STAGES[profile["life_stage"]],
            "description": description, "objective": profile.get("goal") or route["premise"],
            "status": state["status"], "hero": state["hero"], "story": route, "clues": state["clues"],
            "outcome": state["outcome"], "suggestions": _suggestions(state), "life_choices": _action_groups(state),
            "encounter": None,
            "dashboard": {"heading": "Life record", "stats": stats}}


def _result(text):
    return {"narration": text, "facts": [text], "roll": None}


def _advance(state):
    hero = state["hero"]
    life = state["life_paths"]
    age = hero["profile"]["age"]
    income = life["pension"] + (_pay(life, age) if life["job"] else 0)
    life["savings"] += income
    care = min(life["savings"], len(life["dependents_since"]) * 75)
    life["savings"] -= care
    housing = {"rented": ANNUAL_RENT, "owned": ANNUAL_UPKEEP}.get(life["home"], 0)
    # A household can carry a shortfall without a surprise eviction.
    owed = life.get("housing_owed", 0) + housing
    paid = min(life["savings"], owed)
    life["savings"] -= paid
    life["housing_owed"] = owed - paid
    life["dependents_since"] = [start for start in life["dependents_since"] if age + 1 - start < 18]
    life.update(commitments=COMMITMENTS, opportunity_taken=False)
    _set_age(hero, age + 1)
    lines = [f"You turn {age + 1}."]
    if income:
        lines.append(f"After ordinary living expenses, you earn ${income:,}.")
    if care:
        lines.append(f"Your household uses ${care:,} for childcare.")
    if paid:
        lines.append(f"You pay ${paid:,} toward housing.")
    if life["housing_owed"]:
        lines.append(f"You carry ${life['housing_owed']:,} in housing costs into next year.")
    if income or care or paid:
        lines.append(f"Your balance is ${life['savings']:,}.")
    if life["mentoring"]:
        _improve(life, "bonds", 2)
        lines.append("Your mentoring circle meets again this year.")
    if milestone := MILESTONES.get(age + 1):
        lines.append(milestone)
    lines.append(f"This year's opportunity is “{_opportunity(age + 1)[0]}.”")
    return _result(" ".join(lines))


def _improve(life, field, amount):
    life[field] = max(0, min(100, life[field] + amount))


def _tuition(age):
    return 75 if age < 18 else 250


def _promotion_ready(life):
    level = life["rank"] + 1
    return level <= 2 and life["learning"] >= 6 * level and life["experience"] >= 3 * level


def _housing(life, age, move):
    if age < 18:
        return None, "Independent housing opens at age 18."
    current = life["home"]
    if move == RENT:
        if current:
            return None, "You already have independent housing."
        if life["savings"] < RENT_DEPOSIT:
            return None, f"A rental deposit requires ${RENT_DEPOSIT} in savings."
        life.update(home="rented", savings=life["savings"] - RENT_DEPOSIT)
        return f"You put down a refundable ${RENT_DEPOSIT} deposit and pick up the keys. Rent is ${ANNUAL_RENT} a year.", None
    if move == BUY:
        deposit = RENT_DEPOSIT if current == "rented" else 0
        if current == "owned":
            return None, "You already own your home."
        if life["savings"] + deposit < HOME_PRICE:
            return None, f"A home costs ${HOME_PRICE:,}. A rental deposit can count toward the price."
        life.update(home="owned", savings=life["savings"] + deposit - HOME_PRICE)
        return f"You buy a home with ${HOME_PRICE:,} in equity. Annual upkeep is ${ANNUAL_UPKEEP}.", None
    if move == SELL and current == "owned":
        life.update(home="", savings=life["savings"] + HOME_PRICE)
        return f"You sell the home and release ${HOME_PRICE:,} in equity. Your annual upkeep ends.", None
    if move == MOVE and current == "rented":
        life.update(home="", savings=life["savings"] + RENT_DEPOSIT)
        return f"You return the keys and recover your ${RENT_DEPOSIT} deposit. Your annual rent ends.", None
    return None, "Your current housing has no such agreement to close."


def _household(life, age, move):
    if age < 18:
        return None, "This household choice opens in adulthood."
    if move == MEET:
        if life["neighbor"]:
            return None, f"You already know {life['neighbor']}."
        first = ("Avery", "Rowan", "Sam", "Robin")[age % 4]
        name = f"{first} from the neighborhood"
        suffix = 1
        while name.casefold() in life["connections"]:
            suffix += 1
            name = f"{first} from the neighborhood ({suffix})"
        life["neighbor"] = name
        life["connections"][name.casefold()] = {"name": name, "visits": 1}
        _improve(life, "bonds", 3)
        return f"You meet {first}, an adult neighbor. You both agree to catch up again.", None
    if move == PARTNER:
        peer = life["connections"].get(life["neighbor"].casefold())
        if not peer or peer["visits"] < 3 or life["partnership"]:
            return None, "A partnership conversation opens after three visits with your adult neighbor while you are both independent."
        life["partnership"] = True
        _improve(life, "bonds", 8)
        return f"You and {life['neighbor']} talk it through. You both choose a partnership.", None
    if move == SEPARATE:
        if not life["partnership"]:
            return None, "You have no partnership to end."
        life["partnership"] = False
        return "You end the partnership. That chapter stays in your journal and your connection is still part of your life.", None
    if age < 65 or life["mentoring"]:
        return None, "From age 65 you can make a lasting commitment to a mentoring circle."
    life["mentoring"] = True
    return "You become a mentor. Each year at the circle strengthens your network of support.", None


def _activity(state, move, detail):
    life = state["life_paths"]
    age = state["hero"]["profile"]["age"]
    offer, narrative, first, second = _opportunity(age)
    if move == offer:
        if life["opportunity_taken"]:
            return None, "You have already taken up that invitation this year."
        life["opportunity_taken"] = True
        _improve(life, first, 2)
        _improve(life, second, 2)
        return narrative, None
    if move == STUDY:
        _improve(life, "learning", 2)
        return f"Practice brings your learning to {life['learning']} points.", None
    if move == COURSE:
        fee = _tuition(age)
        if age < 13:
            return None, "Further courses open at age 13. Practicing a skill is free at every age."
        if life["learning"] == 100:
            return None, "You already hold the highest level of training."
        if life["savings"] < fee:
            return None, f"Tuition is ${fee}. You can practice a skill for free or save for the course."
        life["savings"] -= fee
        _improve(life, "learning", 6)
        return f"The course costs ${fee} and brings your learning to {life['learning']} points.", None
    if move == REST:
        _improve(life, "wellbeing", 10)
        return f"Time set aside for rest brings your wellbeing to {life['wellbeing']} out of 100.", None
    if move == CONNECT:
        if detail:
            entry = life["connections"].setdefault(detail.casefold(), {"name": detail, "visits": 0})
            entry["visits"] += 1
            visits = entry["visits"]
            text = f"You make time for {entry['name']}. This is your first visit." if visits == 1 else (
                f"You make time for {entry['name']} again. Your journal now records {visits} visits.")
        else:
            text = "You make room for a conversation and give someone your full attention."
        _improve(life, "bonds", 7)
        _improve(life, "wellbeing", 2)
        return text, None
    if move == CAREGIVE:
        if age < 18:
            return None, "Welcoming a child into your care becomes available at age 18."
        if life["dependents_since"] and life["dependents_since"][-1] == age:
            return None, "Your household is settling in with its newest member this year."
        life["children"] += 1
        life["dependents_since"].append(age)
        _improve(life, "bonds", 8)
        return (f"Your household welcomes a child. Your life record now includes {life['children']} "
                f"{'child' if life['children'] == 1 else 'children'}. Up to $75 a year goes toward their care until adulthood."), None
    if move in (RENT, BUY, MOVE, SELL):
        return _housing(life, age, move)
    if move in (MEET, PARTNER, SEPARATE, MENTOR):
        return _household(life, age, move)
    if age < 16:
        return None, "Paid work opens at age 16. You can practice a skill or explore this year's invitation now."
    if move == APPLY:
        job = detail or ("Part-time assistant" if age < 18 else "Community assistant")
        if life["job"].casefold() == job.casefold():
            return None, f"You already hold the position of {life['job']}."
        life.update(job=job, rank=0)
        return f"You take a position as {job}. Your yearly disposable income from work is ${_pay(life, age):,}.", None
    if move == PROMOTE:
        if not life["job"] or not _promotion_ready(life):
            return None, "Senior work needs 6 learning points and 3 paid shifts. Lead work needs 12 points and 6 shifts."
        life["rank"] += 1
        return f"You earn the title of {_work(life)}. Your yearly disposable income from work rises to ${_pay(life, age):,}.", None
    if move == RETIRE:
        if age < 65 or not life["job"]:
            return None, "You can retire from a paid position from age 65."
        # Going back to work and retiring again cannot stack benefits.
        life["pension"] = max(life["pension"], _pay(life, age) // 2)
        life["job"] = ""
        return f"You leave your position. Your yearly retirement income after expenses is ${life['pension']:,}.", None
    # A paid shift is available as casual work even without a regular job.
    earned = _pay(life, age) // 4
    life["experience"] += 1
    life["savings"] += earned
    _improve(life, "wellbeing", -5)
    return f"You finish a paid shift and save ${earned:,}. Your savings now total ${life['savings']:,}.", None


def resolve(state, action):
    """Handle an explicit calendar action. Return None for the existing freeform storyteller."""
    life = state["life_paths"]
    age = state["hero"]["profile"]["age"]
    raw = " ".join(action.split())
    key = raw.casefold().rstrip(".!?")
    if label := QUESTIONS.get(key):
        return _result(f"{label}: {_ledger(state).get(label, 'Independent')}.")
    if key == "review housing options":
        return _result(f"At age 18 you can rent with a refundable ${RENT_DEPOSIT} deposit and ${ANNUAL_RENT} yearly rent. "
                       f"Buying costs ${HOME_PRICE:,} with ${ANNUAL_UPKEEP} annual upkeep. Unpaid costs carry forward.")
    if key in {"what can i do this year", "what are my life options", "what are my options this year"}:
        actions = [action for group in _action_groups(state) for action in group["actions"]]
        options = ", ".join([*_suggestions(state), *actions])
        return _result(f"On your calendar: {options}. You can also tell your own story, "
                       "befriend someone by name, or apply for work as a chosen profession from age 16.")
    if "?" in raw:
        return None
    command = re.sub(r"^i\s+", "", raw.rstrip(".!"), flags=re.I)
    names = (YEAR, STUDY, CONNECT, REST, APPLY, SHIFT, RETIRE, COURSE, CAREGIVE, MEET, PARTNER, SEPARATE,
             RENT, BUY, MOVE, SELL, PROMOTE, MENTOR, _opportunity(age)[0])
    move = {name.casefold(): name for name in names}.get(command.casefold()) or COMMANDS.get(command.casefold())
    detail = None
    if life["neighbor"] and command.casefold() == f"spend time with {life['neighbor']}".casefold():
        move, detail = CONNECT, life["neighbor"]
    if not move:
        match = re.fullmatch(r"(befriend|spend time with|apply for work as)\s+(.+)", command, re.I)
        if (not match or len(match[2]) > 58 or not NAME.fullmatch(match[2])
                or re.search(r"\b(?:or|instead|without|unless|nobody|never|except|not|later)\b", match[2], re.I)):
            return None
        move = APPLY if match[1].casefold() == "apply for work as" else CONNECT
        detail = re.sub(r"^(?:an?|the)\s+", "", match[2], flags=re.I) if move == APPLY else match[2]
    if move == YEAR:
        return _advance(state)
    if not life["commitments"]:
        return _result("Your commitments for this year are full. Keep telling the story or advance one year to make new commitments.")
    previous_education = _education(life["learning"])
    text, unavailable = _activity(state, move, detail)
    if unavailable:
        return _result(unavailable)
    life["commitments"] -= 1
    credential = _education(life["learning"])
    if previous_education != credential:
        text += f" Education milestone earned: {credential}."
    return _result(text)
