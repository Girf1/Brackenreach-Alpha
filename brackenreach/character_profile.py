"""Character setup fields and life events for player-authored stories."""

import re

from . import portrait_description, story_safety


MAX_AGE = 9999
STAGES = {"child": "Child", "teen": "Teen", "adult": "Adult", "elder": "Elder"}
TEXT_LIMITS = {"role": 96, "goal": 160, "ties": 160, "appearance": portrait_description.DESCRIPTION_LIMIT,
               "starting_resources": 120, "sex": 48, "preferences": 160}
FOCUSES = {
    "character": "The character's identity and their goal",
    "family": "A household, close relationships, or a story spanning life stages",
    "craft": "A trade, career, creative project, or business",
    "exploration": "Travel, discovery, survival, or reaching somewhere new",
    "investigation": "Solving a mystery, recovering something, or getting to the truth",
    "tabletop": "An adventure that explicitly uses tabletop fantasy rules",
}
FIELD_LABELS = {
    "role": "Role or background", "goal": "What they want", "ties": "People or connections",
    "starting_resources": "Starting resources", "appearance": "Appearance notes",
    "sex": "Sex (optional)", "preferences": "Interests and personal preferences",
}
FOCUS_LABELS = {
    "family": {"role": "Place in the household", "ties": "Family or caregivers"},
    "craft": {"role": "Trade or project", "starting_resources": "Tools, savings, or a place to work"},
    "exploration": {"role": "Role on the journey", "starting_resources": "Supplies or transport"},
    "investigation": {"role": "Connection to the mystery", "starting_resources": "Clues or contacts"},
    "tabletop": {"role": "Background or custom lineage", "starting_resources": "Mementos or other belongings"},
}
RESOURCE_FOCUSES = {"craft", "exploration", "investigation", "tabletop"}
TABLETOP = re.compile(r"\b(?:d\s*&\s*d|dnd|dungeons\s+(?:and|&)\s+dragons|d20s?|"
                      r"tabletop (?:fantasy|rules|campaign|adventure)|roll (?:the )?dice)\b", re.I)
NO_TABLETOP = re.compile(r"\b(?:no|without|avoid|skip|not|don't want|do not want)\s+(?:(?:any|an?)\s+)?"
                         r"(?:d\s*&\s*d|dnd|dungeons\s+(?:and|&)\s+dragons|tabletop|fantasy (?:rules|mechanics)|dice)\b", re.I)
ROLE_CLAUSE = re.compile(r"\b(?:my character is|my role is|i am|i['’]m|i start as|"
                         r"(?:start|begin)\s+(?:out\s+)?as|play(?:\s+as)?|(?:i want|want) to be|roleplay as)\s+"
                         r"(?:(?:an?|the)\s+)?([^.!?;\n]{1,160})", re.I)
PERSON_NAME = re.compile(r"(?i:\b(?:named|called)\s+)([^\W\d_][\w’'-]{0,24}(?:\s+[A-Z][\w’'-]{0,20})?)")
INTRODUCTION = re.compile(r"^([^\W\d_][\w’'-]{0,24}(?:\s+[A-Z][\w’'-]{0,20})?),\s+(?:(?:an?|the)\s+)?")
ROLE_END = re.compile(r"\b(?:whose|who|with|and (?:i|want))\b", re.I)
AGE_CLAUSE = re.compile(r"\b(?:i (?:start|begin)(?: out)?|(?:start|begin)ing(?: out)?)\s+(?:at\s+|as\s+(?:an?\s+)?)"
                        r"([^.!?;,\n]{1,48})", re.I)
GOAL_CLAUSE = re.compile(r"\b(?:my goal is(?: to)?|i want to(?: become| build| learn| find| make| win| reach)?)(?=\s)"
                         r"\s*([^.!?;,\n]{1,140})", re.I)
APPEARANCE_CLAUSE = re.compile(r"\b(?:my appearance(?: is|:)|my character looks|i look|i have)\s+([^.!?;\n]{1,320})", re.I)
WRITTEN_AGE = re.compile(r"\b(\d{1,4})[- ]years?[- ]old\b|\b(?:age|aged)\s+(\d{1,4})\b", re.I)
LIFE_WORDS = re.compile(r"\b(?:child|kid|toddler|teen(?:ager)?|adult|elder|elderly)\b", re.I)
RELATION_WORDS = re.compile(r"\b(?:my (?:family|mom|mum|dad|mother|father|grandmother|grandfather|sister|brother|guardian)|"
                            r"adoptive families|caregivers?|grow up|coming of age|household|family life)\b", re.I)
FAMILY_TIE = re.compile(r"(?:^|(?<=[.!?]))\s*(my (?:family|mom|mum|dad|mother|father|grandmother|grandfather|"
                        r"sister|brother|guardian)\b[^.!?;\n]{0,115})", re.I)
FOCUS_PATTERNS = {
    "investigation": re.compile(r"\b(?:\w+ detective|investigat\w*|murder mystery|solve (?:the|a) mystery|case files?)\b", re.I),
    "craft": re.compile(r"\b(?:millionaire|my career|earn a living|make a living|run a (?:shop|business|bakery)|"
                        r"start a business|craftsperson|write a novel|apprentice|entrepreneur)\b", re.I),
    "exploration": re.compile(r"\b(?:explor\w+|expedition|map an?|venture into|shipwreck\w*|on an expedition)\b", re.I),
}
AGE_INCREASE = re.compile(r"^\s*(?:i\s+)?(?:skip (?:ahead|forward)|jump (?:ahead|forward)|fast[- ]forward)"
                          r"\s+(?:by\s+)?([1-9]\d{0,3}|[a-z]+)\s+years?(?=[.!?,; ]|$)", re.I)
AGE_AT = re.compile(r"^\s*(?:(?:i am|i['’]m) now\s+(\d{1,4})\s+years? old|"
                    r"(?:age up to|skip ahead to age|fast[- ]forward to age)\s+(\d{1,4})(?:\s+years? old)?)"
                    r"(?=\s*(?:[.!?,;]|$))", re.I)
STAGE_AT = re.compile(r"^\s*(?:age up to|skip ahead to|fast[- ]forward to)\s+"
                      r"(childhood|adolescence|adulthood|old age)(?=\s*(?:[.!?,;]|$))", re.I)
AGE_PERIODS = {"childhood": "child", "adolescence": "teen", "adulthood": "adult", "old age": "elder"}
UNCHANGED_AGE = re.compile(r"\b(?:do not|don['’]t|never)\s+(?:age|change my age)\b|"
                           r"\b(?:stay|remain) (?:at )?the same age\b|\bwithout age?ing\b", re.I)
YEARS = dict(zip("one two three four five six seven eight nine ten eleven twelve".split(), range(1, 13)))


def valid_text(value, maximum):
    if not isinstance(value, str):
        raise ValueError("Character descriptions must be text.")
    text = " ".join(story_safety.display_text(value).split())
    if not text:
        return ""
    try:
        text.encode("utf-8")
    except UnicodeEncodeError as error:
        raise ValueError("A character description contains unsupported characters.") from error
    if len(text) > maximum:
        raise ValueError(f"Keep this character description within {maximum} characters.")
    if not story_safety.is_safe_narration(text):
        raise ValueError("Keep character details appropriate and within the story.")
    return text


def stage_for_age(age):
    if age < 13:
        return "child"
    if age < 18:
        return "teen"
    return "elder" if age >= 65 else "adult"


def validate(profile, *, human=False):
    if not isinstance(profile, dict) or profile.keys() - {*TEXT_LIMITS, "age", "life_stage"}:
        raise ValueError("Choose valid character profile fields.")
    clean = {}
    for key, limit in TEXT_LIMITS.items():
        if key in profile and (value := valid_text(profile[key], limit)):
            clean[key] = value
    age = profile.get("age")
    if age is not None:
        if type(age) is not int or not 0 <= age <= MAX_AGE:
            raise ValueError(f"Enter an age from 0 to {MAX_AGE} in whole years.")
        clean["age"] = age
    stage = profile.get("life_stage")
    if stage not in (None, ""):
        if not isinstance(stage, str) or stage not in STAGES:
            raise ValueError("Choose a valid life stage.")
        clean["life_stage"] = stage
    if human and age is not None:
        clean["life_stage"] = stage_for_age(age)
    return clean


def _mentioned(text, option):
    return bool(re.search(rf"(?<!\w){re.escape(option)}(?!\w)", text, re.I))


def _pick(text, options):
    # Prefer the whole expression ("wood half-elf" before "elf").
    words = text.replace("-", " ")
    for item in sorted(options, key=lambda o: -len(o["name"])):
        if any(_mentioned(words, value.replace("-", " ")) for value in (item["name"], item["id"])):
            return item["id"]
    return None


def _age_from_role(text):
    age = WRITTEN_AGE.search(text)
    if age:
        return {"age": int(age[1] or age[2])}
    word = LIFE_WORDS.search(text)
    if word:
        stage = {"kid": "child", "toddler": "child", "teenager": "teen", "elderly": "elder"}
        return {"life_stage": stage.get(word[0].lower(), word[0].lower())}
    return {}


def setup(premise, catalog, model=None, *, play_mode=None):
    """Map premise evidence and a bounded model recommendation to known game fields."""
    model = model if isinstance(model, dict) else {}
    role = ROLE_CLAUSE.search(premise)
    role_text = ROLE_END.split(role[1], maxsplit=1)[0] if role else ""
    age_clause = AGE_CLAUSE.search(premise)
    named = PERSON_NAME.search(role_text)
    introduction = INTRODUCTION.match(role_text)
    if introduction and not introduction[1][0].isupper():
        introduction = None
    if introduction:
        role_text = role_text[introduction.end():]
    name = named or introduction or (PERSON_NAME.search(age_clause[1]) if age_clause else None)
    details = _age_from_role(age_clause[1] if age_clause else role_text)
    choices = {}
    for key, options in (("race", catalog["races"]), ("class", catalog["classes"]), ("gender", catalog["genders"])):
        choice = _pick(role_text, options)
        if not choice:
            choice = next((item["id"] for item in options if model.get(key) == item["id"]
                           and _mentioned(premise, item["name"])), None)
        if choice:
            choices[key] = choice

    if play_mode:
        mode = "adventure" if play_mode == "tabletop" else "general"
    elif NO_TABLETOP.search(premise):
        mode = "general"
    elif TABLETOP.search(premise) or choices.keys() >= {"race", "class"} and choices["race"] != "human":
        mode = "adventure"
    else:
        mode = "adventure" if model.get("mode") == "adventure" else "general"

    focus = model.get("focus")
    if play_mode == "tabletop":
        focus = "tabletop"
    elif play_mode == "life_paths":
        focus = "family"
    elif details.get("life_stage") in ("child", "teen") or ("age" in details and details["age"] < 18) or RELATION_WORDS.search(premise):
        focus = "family"
    elif mode == "adventure":
        focus = "tabletop"
    elif not isinstance(focus, str) or focus not in FOCUSES or focus in ("character", "tabletop"):
        focus = next((key for key, pattern in FOCUS_PATTERNS.items() if pattern.search(premise)), "character")

    for key, limit in TEXT_LIMITS.items():
        value = model.get(key)
        if isinstance(value, str) and len(value) <= limit and value.lower() in premise.lower():
            try:
                details[key] = valid_text(value, limit)
            except ValueError:
                continue
    if "role" not in details and role_text:
        short_role = re.split(r"\b(?:named|called)\b|,", role_text, maxsplit=1, flags=re.I)[0]
        try:
            if short_role := valid_text(short_role.strip(", "), TEXT_LIMITS["role"]):
                details["role"] = short_role
        except ValueError:
            pass
    if "goal" not in details and (goal := GOAL_CLAUSE.search(premise)):
        try:
            details["goal"] = valid_text(goal[0], TEXT_LIMITS["goal"])
        except ValueError:
            pass
    if focus == "family" and "ties" not in details and (tie := FAMILY_TIE.search(premise)):
        try:
            details["ties"] = valid_text(tie[1], TEXT_LIMITS["ties"])
        except ValueError:
            pass
    appearance_clause = APPEARANCE_CLAUSE.search(premise)
    appearance_text = appearance_clause[1] if appearance_clause else role[1] if role else ""
    if appearance_clause and "appearance" not in details:
        try:
            details["appearance"] = valid_text(appearance_clause[1], TEXT_LIMITS["appearance"])
        except ValueError:
            pass

    if mode == "adventure" and (class_id := choices.get("class")):
        options = next(entry["subclasses"] for entry in catalog["classes"] if entry["id"] == class_id)
        if specialization := _pick(premise, options):
            choices["subclass"] = specialization
    if mode == "general":
        choices = {key: value for key, value in choices.items() if key == "gender"}
        if "age" in details:
            details["life_stage"] = stage_for_age(details["age"])
    appearance = portrait_description.interpret(appearance_text, catalog["appearance"])["appearance"]
    if appearance:
        choices["appearance"] = appearance

    labels = {**FIELD_LABELS, **FOCUS_LABELS.get(focus, {})}
    if play_mode in ("life_paths", "free_roam"):
        labels.update(ties="Family and important people", goal="Personal goal")
    if play_mode == "life_paths":
        labels["role"] = "Background or occupation"
    resources_relevant = (focus in RESOURCE_FOCUSES or mode == "adventure" or "starting_resources" in details
                          or (focus == "family" and FOCUS_PATTERNS["craft"].search(premise)))
    fields = [{"id": key, "label": labels[key], "max_length": maximum}
              for key, maximum in TEXT_LIMITS.items()
              if (key != "starting_resources" or resources_relevant or play_mode in ("life_paths", "free_roam"))
              and (key not in ("sex", "preferences") or play_mode in ("free_roam", "life_paths"))]
    response = {"mode": mode, "focus": focus, "source": "model" if model else "local", "defaults": details,
                "choices": choices, "fields": fields}
    candidate = name[1] if name else model.get("name")
    if isinstance(candidate, str) and candidate in premise:
        try:
            if candidate := valid_text(candidate, 40):
                response["name"] = candidate
        except ValueError:
            pass
    return response


def age_up(hero, action):
    """Record explicit player-declared years or life stages."""
    profile = hero.get("profile")
    if not profile or UNCHANGED_AGE.search(action):
        return None
    at = AGE_AT.match(action)
    increase = AGE_INCREASE.match(action) if "age" in profile else None
    named_stage = STAGE_AT.match(action)
    if named_stage:
        stage = AGE_PERIODS[named_stage[1].lower()]
        if profile.get("life_stage") == stage:
            return None
        profile["life_stage"] = hero["visual"]["life_stage"] = stage
        profile.pop("age", None)
        return f"The player character's life stage is now {STAGES[stage].lower()}."
    if at:
        age = int(at[1] or at[2])
    elif increase:
        word = increase[1].lower()
        years = int(word) if word.isdecimal() else YEARS.get(word, 0)
        age = profile["age"] + years
    else:
        return None
    if not 0 <= age <= MAX_AGE or profile.get("age") == age:
        return None
    profile["age"] = age
    if hero.get("grounded") or hero.get("race_id") == "human":
        profile["life_stage"] = stage_for_age(age)
        hero["visual"]["life_stage"] = profile["life_stage"]
    return f"The player character is now {age} years old."


FREE_ROAM_DETAILS = {
    "goal": ("goal", "Goal"),
    "family": ("ties", "Family"),
    "preferences": ("preferences", "Personal preferences"),
}
EDIT_DETAIL = re.compile(r"^(?:set|change|update) my (goal|family|preferences) to\s+(.+)$", re.I)


def edit_free_roam_detail(hero, action):
    """Apply an explicit character-sheet edit as part of the same saved turn."""
    match = EDIT_DETAIL.fullmatch(action)
    if not match:
        return None
    key, label = FREE_ROAM_DETAILS[match[1].lower()]
    try:
        value = valid_text(match[2], TEXT_LIMITS[key])
    except ValueError as error:
        return str(error)
    hero.setdefault("profile", {})[key] = value
    return f"{label} updated on your character sheet: {value}"
