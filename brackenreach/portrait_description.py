"""Interpret a short appearance description using the game's portrait catalog."""

import re
from typing import NamedTuple


DESCRIPTION_LIMIT = 320
CONTEXT = {
    "hair": r"hair(?:style|cut)?|locks|tresses|fringe",
    "hair_color": r"hair|locks|tresses|curls|braids|mohawk|bun|fringe|bob|locs|dreadlocks|undercut",
    "build": r"build|frame|figure|shoulders|body",
    "skin": r"skin(?: tone)?|complexion|scales",
    "eyes": r"eyes?|irises?|iris",
    "face": r"face|jaw(?:line)?|cheeks?|chin",
    "nose_shape": r"nose|nasal bridge|nose bridge|bridge of (?:my|the) nose",
    "eye_shape": r"eyes?|eyelids?|lids?|upper lids?",
    "brow_shape": r"(?:eye)?brows?",
    "hair_part": r"(?:hair )?part(?:ing)?",
    "hair_streak": (r"(?:hair |fringe )?streaks?(?!\s+(?:on|in|down|across|through|along)\s+"
                    r"(?:(?:my|the|his|her|their|one)\s+)?(?:cheeks?|face|skin|jacket|coat|shirt|cloak|sky)\b)"
                    r"|hair highlights?"),
    "lighting": r"(?:portrait |key |studio |booth )?light(?:ing)?|daylight",
    "face_detail": r"face|cheeks?|skin|nose|forehead|brow|chin|markings?",
    "adornment": r"face|ears?|cheeks?|nose|accessor(?:y|ies)",
    "style": r"clothes|clothing|outfit|jackets?|coats?|cloaks?|capes?|garb|shirts?|blouses?|robes?|tunics?|wrap|wears?|wearing",
    "clothing_color": r"clothes|clothing|outfit|jackets?|coats?|cloaks?|capes?|garb|shirts?|blouses?|robes?|tunics?|suits?|dress|workwear|wrap",
}

# These aliases need a nearby feature noun because colors and shapes cross fields.
ALIASES = {
    "hair": {
        "cropped": "short|cropped|close cropped|close cut|buzz cut|buzzed",
        "swept": "swept|side swept|combed back",
        "long": "long|flowing|shoulder length|waist length",
        "braids": "braided",
        "bald": "shaved|bald",
        "curly": "curly|coiled|ringleted|wavy",
        "bob": "bob",
    },
    "hair_color": {
        "night": "black|night black|jet black|raven|ebony",
        "chestnut": "brown|chestnut|auburn|brunette",
        "straw": "straw blond|blond|blonde|golden",
        "copper": "copper|red|ginger|orange|rust red",
        "silver": "silver|gray|grey|salt and pepper",
        "white": "white|ivory|snow white|platinum",
        "indigo": "indigo|blue|blue black|violet|purple",
        "jade": "jade|green|teal|turquoise|mint|emerald",
        "rose": "rose pink|pink|rose|magenta",
    },
    "build": {
        "slender": "slender|lean|slim|thin|lanky|willowy",
        "balanced": "balanced|average|medium",
        "broad": "broad|wide|muscular|athletic",
        "stout": "stout|stocky|compact|heavyset",
    },
    "skin": {
        "fair": "fair|light|pale|peach",
        "tawny": "tawny|tan|tanned|olive|light brown",
        "brown": "brown|bronze|copper|copper brown|medium brown",
        "deep": "deep|deep brown|dark|dark brown|dark bronze|ebony|obsidian",
        "ash": "ash|ashen|gray|grey|charcoal|stone",
        "moss": "moss|moss green|green|jade|emerald|sage",
        "crimson": "crimson|red|brick red|scarlet|ruby",
        "azure": "azure|blue|sapphire|cerulean|blue gray",
        "porcelain": "porcelain|ivory|white|chalk white|alabaster",
        "plum": "plum|purple|violet|lavender|lilac",
        "gold": "gold|golden|gilded",
    },
    "eyes": {
        "hazel": "hazel|brown",
        "amber": "amber|gold|golden|honey|yellow",
        "blue": "blue|ice blue|icy blue|azure|sapphire|sky blue",
        "green": "green|emerald|jade|moss",
        "silver": "silver|gray|grey|steel gray",
        "violet": "violet|purple|lavender|lilac|amethyst",
        "red": "red|crimson|ruby|scarlet",
        "white": "white|pearl|ivory|opalescent",
        "mismatched": "mismatched|different colored|two different colored",
    },
    "face": {
        "heart": "heart|heart shaped tapered",
        "oval": "oval|oval shaped",
        "square": "square|square shaped|blocky",
        "angular": "angular|sharp|sharp edged|faceted",
        "round": "round|rounded|soft round",
        "long": "long|elongated|long narrow",
    },
    "nose_shape": {
        "straight": "straight|even", "aquiline": "aquiline|hooked|high bridged|roman",
        "button": "button|snub|upturned", "broad": "broad|wide",
        "crooked": "crooked|bent|off center",
    },
    "eye_shape": {
        "almond": "almond|almond shaped", "hooded": "hooded|heavy lidded|heavy|tired|sleepy",
        "round": "round|wide open|round shaped", "upturned": "upturned|upswept",
    },
    "brow_shape": {
        "natural": "natural|soft", "straight": "straight|level|flat", "arched": "arched|high arched",
        "skeptical": "skeptical|sceptical|asymmetric|asymmetrical|quizzical",
    },
    "hair_part": {
        "natural": "natural|original", "left": "left|left side",
        "center": "center|centre|middle", "right": "right|right side",
    },
    "hair_streak": {
        "crimson": "red|crimson|scarlet|ruby", "silver": "silver|gray|grey|white",
        "gold": "gold|golden|blond|blonde", "teal": "teal|turquoise|blue green",
    },
    "lighting": {
        "studio": "studio|neutral|balanced", "amber": "amber|warm amber|golden|warm",
        "overcast": "overcast|cloudy|cool|cold",
    },
    "style": {
        "simple": "simple|plain|basic",
        "workwear": "practical|work|utility|canvas",
        "formal": "formal|tailored|dressy",
        "street": "street|urban|casual|layered",
        "woodland": "woodland|leafy|draped",
    },
    "clothing_color": {
        "cream": "cream|white|ivory|beige|off white",
        "umber": "umber|brown|earthy|rust|chestnut",
        "burgundy": "burgundy|maroon|wine red|red|crimson|oxblood",
        "forest": "forest green|forest|green|olive|moss|emerald",
        "navy": "navy|navy blue|blue|indigo|denim",
        "violet": "purple|violet|plum|lavender|lilac",
        "black": "black|ebony|charcoal|jet black",
    },
}

# A distinctive term can stand alone in an appearance-only field.
DISTINCT = {
    "jaw_width": {"step-2": "narrow jaw|tapered jaw", "step-8": "broad jaw|wide jaw|strong jaw"},
    "cheek_relief": {"step-2": "soft cheeks|soft cheekbones", "step-8": "high cheekbones|pronounced cheekbones"},
    "bridge_height": {"step-2": "low nose bridge|low nasal bridge|short snout", "step-8": "high nose bridge|high nasal bridge|long snout"},
    "eye_spacing": {"step-2": "close set eyes|closely spaced eyes", "step-8": "wide set eyes|widely spaced eyes"},
    "lip_volume": {"step-2": "thin lips|slim lips", "step-8": "full lips|plump lips"},
    "face_age": {"step-2": "youthful features|smooth complexion", "step-8": "weathered features|weathered face|aged features"},
    "hair": {
        "cropped": "buzz cut|buzzed head|crew cut|pixie cut",
        "swept": "parted hair|parted haircut|parted hairstyle|hair is parted",
        "bald": "bald|shaved head|clean shaven scalp|no hair",
        "curly": "curls|ringlets|afro",
        "braids": "braids|braided|plaits|cornrows|pigtail braids",
        "mohawk": "mohawk|fauxhawk",
        "bun": "bun|topknot|chignon|top knot",
        "bob": "bob cut|bob haircut|chin length bob|blunt bob|french bob|messy bob|asymmetrical bob",
        "locs": "locs|dreadlocks|microlocs",
        "undercut": "undercut|sidecut",
    },
    "brow_shape": {"skeptical": "one raised brow|one raised eyebrow|one brow raised|one eyebrow raised|one eyebrow lifted"},
    "hair_part": {
        "left": "parted on the left|parted to the left|left parted",
        "center": "parted in the middle|parted down the middle|center parted|centre parted|middle parted",
        "right": "parted on the right|parted to the right|right parted",
    },
    "hair_streak": {"none": "no hair streak|no hair streaks|no streak|no streaks|no hair highlights|remove the streak"},
    "build": {
        "broad": "broad shouldered|wide shouldered|muscular",
        "slender": "slender|lanky|willowy",
        "stout": "stocky|heavyset",
    },
    "eyes": {"mismatched": "heterochromia|amber and blue eyes|blue and amber eyes|gold and blue eyes|blue and gold eyes"},
    "face": {
        "heart": "heart shaped face",
        "square": "square jaw|square jawed",
        "angular": "angular features|sharp cheekbones",
        "round": "round cheeks|round faced",
    },
    "face_detail": {
        "none": "no facial marks|unmarked face|clear cheeks",
        "freckles": "freckle|freckles|freckled",
        "scar": "scar|scars|scarred",
        "crackle": "crackle|crackled|cracked porcelain|cracked ceramic|crazed glaze|cracked glaze",
    },
    "adornment": {
        "none": "no portrait accessories|unadorned",
        "spectacles": "spectacles|round spectacles|glasses|round glasses|wire glasses|eyeglasses|round frames|wire frames",
        "earrings": "earring|earrings|ear hoops|dangling hoops",
        "face-paint": "face paint|painted face|war paint|paint on the cheeks|painted cheeks",
    },
    "style": {
        "workwear": "workwear|overalls|dungarees|coveralls|apron",
        "formal": "formalwear|tuxedo|tailored suit|three piece suit|business suit|suit and tie",
        "street": "streetwear|hoodie|tracksuit|bomber jacket",
        "woodland": "woodland garb|ranger garb|leaf cloak|leaf shaped cloak",
    },
}

CLAUSES = re.compile(r"[.!?;,\n]+|[–—]|\b(?:but|plus)\b|\band\b(?!\s+(?:amber|gold|blue)\s+eyes\b)|"
                     r"\bwith\b(?!\s+(?:silver|white|black|gray|grey|red|green|blue)\s+tips\b)", re.I)
FILLER = re.compile(r"^\s*(?:(?:i|my character|they)\s+(?:have|has|am|look|looks|wear|wears)\b|my\b|a\b|an\b|the\b)\s*", re.I)
NEGATION = re.compile(r"\b(?:no|not|never|without|remove|lose|skip|omit|don't want|do not want)\s+(?:\S+\s+){0,3}$", re.I)
UNCHANGED = re.compile(r"\b(?:leave|keep|don't change|do not change|no need to change)\b.*(?:\bas is\b|\bunchanged\b)|"
                       r"\b(?:don't change|do not change|no need to change)\b", re.I)
UNDECIDED = re.compile(r"\b(?:either|maybe|perhaps|possibly|could be)\b.+\bor\b", re.I)
OTHER_PERSON = re.compile(r"\b(?:(?:my|our|the|a|an|another)\s+)?(?:companion|friend|guard|sibling|sister|brother|"
                          r"mother|father|parent|child|roommate|sidekick|enemy|rival|partner|npc|horse|dog|pet)\s+"
                          r"(?:(?:who|that)\s+)?(?:has|have|wears|wore|with|is wearing)\b", re.I)
SWITCH_SUBJECT = re.compile(r"\b(?:i|my character|my hero|the player character)\s+(?:am|have|wear|look|has|wears|looks)\b", re.I)
EYE_PAIR = re.compile(r"\b(?:one|other|left|right)\b[^,;.!?]{0,35}\beye\b|\beye\b[^,;.!?]{0,30}\b(?:other|right|left)\b", re.I)
RESIDUE_WORD = re.compile(r"[\w'’-]+")
GLUE = frozenset("i my me mine a an the they their its is are have has wear wearing wears look looks and with in on of at very slightly really bright softly".split())
TONE_MODIFIERS = (
    "deep|bright|light|dark|dull|pale|warm|cold|cool|icy|soft|muted|glowing|vivid|rich|silver|white|black|gray|grey|"
    "brown|green|blue|golden|red|rose|purple|curly|swept|cropped|braided|long|straight|short|linen|wool|silk|leather|"
    "canvas|woodland|formal|tailored|workwear|utility|casual|layered|blunt|messy|chin length|chin-length|"
    "almond|hooded|heavy-lidded|upturned|round|amber|hazel|violet"
)
GAP = rf"(?:[- ]+(?:{TONE_MODIFIERS})){{0,3}}"
AFTER = r"(?:\s*[:=]\s*|\s+(?:are|is|look|looks|colored|coloured|shaped|like|of)\s+(?:(?:now|currently)\s+)?)"
AUXILIARY = {"face_detail": "none", "adornment": "none", "style": "simple", "clothing_color": "auto",
             "hair_streak": "none"}


class Match(NamedTuple):
    field: str
    option: str
    evidence: str
    local: bool
    fragment: int


def _alternation(aliases):
    terms = sorted(aliases.split("|"), key=len, reverse=True)
    return "|".join(re.escape(term).replace(r"\ ", "[- ]+") for term in terms)


def _compile_rules():
    for field, options in ALIASES.items():
        noun = CONTEXT[field]
        if field == "hair_color":
            noun = rf"(?:{noun})(?![- ]+(?:streak|highlight)s?\b)"
        location = (r"(?:\s+(?:in|through|across)\s+(?:(?:my|the|his|her|their)\s+)?(?:hair|fringe|braids|curls))?"
                    if field == "hair_streak" else "")
        for option, aliases in options.items():
            term = rf"(?:{_alternation(aliases)})"
            yield field, option, re.compile(rf"\b(?:{term}{GAP}[- ]+(?:{noun})|(?:{noun}){AFTER}{term})\b{location}", re.I)
    for field, options in DISTINCT.items():
        for option, aliases in options.items():
            lead = r"(?:hair (?:is )?)?" if field == "hair_part" else ""
            yield field, option, re.compile(rf"\b{lead}(?:{_alternation(aliases)})\b", re.I)


RULES = tuple(_compile_rules())
EVIDENCE = {field: re.compile(rf"\b(?:{nouns})\b", re.I) for field, nouns in CONTEXT.items()}


def _fragments(description):
    fragments = []
    for sentence in re.split(r"[.!?;\n]+", description):
        in_other_person = False
        for raw in CLAUSES.split(sentence):
            part = raw.strip()
            if not part:
                continue
            if SWITCH_SUBJECT.search(part):
                in_other_person = False
            if other := OTHER_PERSON.search(part):
                if before := part[:other.start()].strip():
                    fragments.append((before, in_other_person))
                part = part[other.start():]
                in_other_person = True
            fragments.append((part, in_other_person))
    return tuple(fragments)


def _local_matches(fragments):
    found = {}
    covered = {}
    paired = []
    for index, (fragment, other_person) in enumerate(fragments):
        if other_person or UNCHANGED.search(fragment) or UNDECIDED.search(fragment):
            continue
        best = {}
        for field, option, pattern in RULES:
            for hit in pattern.finditer(fragment):
                negative = NEGATION.search(fragment[:hit.start()])
                if negative and field not in AUXILIARY:
                    continue
                value = AUXILIARY[field] if negative else option
                start = negative.start() if negative else hit.start()
                text = fragment[start:hit.end()]
                # Prefer the most specific match at the last relevant phrase.
                rank = (hit.end(), len(text))
                if field not in best or rank > best[field][0]:
                    best[field] = (rank, Match(field, value, text, True, index), start, hit.end())
        for field, (_, match, start, end) in best.items():
            if field == "hair" and match.option == "swept" and "hair_part" in best and "parted" in match.evidence.lower():
                covered.setdefault(index, []).append((start, end))
                continue
            if field == "eyes" and EYE_PAIR.search(fragment):
                paired.append((match, start, end))
            found[field] = match
            covered.setdefault(index, []).append((start, end))
    unsupported_pair = len({match.option for match, _, _ in paired}) > 1
    if unsupported_pair and found["eyes"].fragment == paired[-1][0].fragment:
        eye_options = {match.option for match, _, _ in paired}
        if eye_options == {"blue", "amber"}:
            match = paired[-1][0]
            quote = " and ".join(item.evidence for item, _, _ in paired)
            found["eyes"] = Match("eyes", "mismatched", quote, True, match.fragment)
            for item, _, _ in paired:
                covered[item.fragment] = [(0, len(fragments[item.fragment][0]))]
            unsupported_pair = False
        else:
            del found["eyes"]
            for match, start, end in paired:
                covered[match.fragment].remove((start, end))
    return found, covered, unsupported_pair


def _model_matches(fragments, forward, options):
    if not isinstance(forward, dict):
        return
    for field, pair in forward.items():
        if (field not in options or not isinstance(pair, list) or len(pair) != 2
                or not all(isinstance(item, str) for item in pair)):
            continue
        option, evidence = pair
        evidence = evidence.strip()
        if option not in options[field] or not 5 <= len(evidence) <= 150 or not EVIDENCE[field].search(evidence):
            continue
        if NEGATION.search(evidence + " ") or re.search(r"\b(?:no|not|without|remove|don't|never)\b", evidence, re.I):
            continue
        for index, (fragment, other_person) in enumerate(fragments):
            if other_person or UNCHANGED.search(fragment) or UNDECIDED.search(fragment):
                continue
            start = fragment.casefold().find(evidence.casefold())
            if start >= 0 and not NEGATION.search(fragment[:start]):
                yield Match(field, option, fragment[start:start + len(evidence)], False, index), start, start + len(evidence)
                break


def _remainder(fragment, spans):
    if not spans:
        return FILLER.sub("", fragment).strip()
    uncovered = list(fragment)
    for start, end in spans:
        uncovered[start:end] = [" "] * (end - start)
    remainder = " ".join("".join(uncovered).split()).strip(" -,:/")
    parts = RESIDUE_WORD.findall(remainder)
    if not any(part.casefold() not in GLUE for part in parts):
        return ""
    return FILLER.sub("", remainder).strip()


def interpret(description, catalog, model=None):
    """Return a patch, evidence and unresolved fragments without changing saved state."""
    options = {field: {option["id"]: option["name"] for option in items} for field, items in catalog.items()}
    fragments = _fragments(description)
    found, covered, unsupported_pair = _local_matches(fragments)
    found = {field: match for field, match in found.items() if field in options and match.option in options[field]}
    for match, start, end in _model_matches(fragments, model, options):
        if match.field not in found and not (unsupported_pair and match.field == "eyes"):
            found[match.field] = match
            covered.setdefault(match.fragment, []).append((start, end))
    unresolved = [_remainder(fragment, covered.get(index, ())) for index, (fragment, _) in enumerate(fragments)]
    return {
        "description": description,
        "appearance": {field: match.option for field, match in found.items()},
        "matched": [{"field": field, "id": match.option, "name": options[field][match.option],
                     "evidence": match.evidence, "source": "local" if match.local else "model"}
                    for field, match in found.items()],
        "unresolved": [text for text in unresolved if text][:8],
        "source": "local" if all(match.local for match in found.values()) else "model",
    }
