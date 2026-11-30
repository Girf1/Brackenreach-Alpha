"""Learn how a player phrases actions from labeled examples and corrections."""

import math
import re
import unicodedata
from collections import defaultdict


EXAMPLES = {
    "talk": (
        "ask", "talk", "speak", "question", "interrogate", "persuade", "negotiate",
        "greet", "say", "tell", "convince", "lie", "bluff", "bargain", "threaten",
        "interview the witness", "hail the ferryman", "call out to the guard",
        "ask the dockhand about Oren", "ask Mara what she saw", "talk to Mara about Oren",
        "talk to the lantern guard", "talk to Warden Rusk", "talk to Oren about protecting the crew",
        '"What happened to the ferry?"', '"Does anyone know where he went?"',
        "what happened to the ferryman", "who was here last night", "where did Oren go",
        "look the guard in the eye", "look the warden in the eye", "look someone straight in the eye",
        "look the guard in the eye and tell him the truth",
    ),
    "search": (
        "search", "inspect", "investigate", "examine", "study", "read", "look", "check",
        "survey", "scan", "listen", "observe", "explore", "rifle through the crate",
        "look around", "look for footprints", "look under the boat", "look in the tollhouse",
        "search the empty ferry", "search the towpath", "search the tollhouse",
        "read the ledger", "check for clues", "find out what happened",
        "are there any footprints", "check whether there are tracks",
    ),
    "sneak": (
        "sneak", "hide", "creep", "slip", "skulk", "tiptoe", "crouch", "stealth",
        "keep out of sight", "duck into the shadows", "sneak past the warden",
        "sneak along the reeds", "move quietly", "follow the guard at a distance",
        "stay hidden", "slip behind the barrels", "walk past the guard unnoticed",
        "quietly follow the guard", "follow the guard without being seen", "thread through the reeds unseen",
    ),
    "fight": (
        "fight", "attack", "hit", "strike", "punch", "kick", "stab", "shoot", "grapple",
        "charge", "slash", "swing", "duel", "ambush", "tackle", "draw my sword", "fire my bow",
        "swing at the guard", "fight the guard", "fight the warden", "rush the guard",
        "try to knock him out", "tackle the warden", "lunge at the lookout",
    ),
    "travel": (
        "travel", "go", "head", "walk", "enter", "leave", "return", "climb", "move",
        "approach", "follow", "cross", "board", "depart", "visit", "sprint", "flee", "run", "wade", "step",
        "run to the road", "break for the bank",
        "travel to the reedbank", "head back to the docks", "head toward the tollhouse",
        "go inside the boathouse", "walk to the quay", "follow the tracks to the reedbank",
        "make for the reedbank", "make for the docks", "barge through the door",
        "travel back to the landing", "travel to the tollhouse",
    ),
    "use": (
        "use", "equip", "drink", "give", "show", "unlock", "open", "free", "grab", "take the lantern", "pick up",
        "present the evidence", "apply the salve", "hand over the ferry token", "drink a potion",
        "use the brass ferry token", "use the key to free Oren", "use the ledger to expose Rusk",
        "give the token to the guard", "show the ledger to Mara", "free the ferryman", "take the key",
        "offer the token", "pass the token to a friend", "pass the lamp to the dockhand",
    ),
    "rest": (
        "rest", "sleep", "nap", "camp", "recover", "heal", "wait", "bandage", "take a break",
        "take a short rest", "take a breather",
        "sit by the fire", "rest at the brazier", "catch my breath", "tend to my wounds",
        "stop to recover", "patch myself up", "make camp for the night", "stay by the fire to rest",
        "drift off to sleep by the fire", "sleep next to the brazier",
    ),
    "other": (
        "roll a die", "check my character sheet", "what can I do", "what are my options",
        "out of character", "remind me of the rules", "where am I", "do nothing",
        "skip my turn", "never mind", "hello", "help", "cancel the last action",
    ),
}

STOP_WORDS = frozenset(
    "a an the i i'd i'll i'm me my mine you your he him his she her we us our they them "
    "their it its myself yourself himself herself themselves this that these those of on in to at as "
    "by for from with into onto and or but if is am are was be can could would should will do does "
    "did want try please then just up about there here some out really like attempt let's"
    .split()
)
NEGATIONS = frozenset({"not", "no", "never", "don't", "won't", "can't", "shouldn't", "wouldn't"})
LEADING_MODIFIERS = frozenset({"boldly", "carefully", "cautiously", "quietly", "quickly", "silently", "slowly"})
WORD_OR_BOUNDARY = re.compile(r"[^\W\d_]+(?:'[^\W\d_]+)?|[,.!?;:]", re.UNICODE)
SEQUENCES = re.compile(r"\s+(?:and then|and|then|or)\s+")
QUOTED_SPEECH = re.compile(r'["“][^"”]*["”]')
INTRO_ALTERNATIVE = re.compile(
    r'^(?:instead of|rather than|without)\s+[^,.!?"“]{1,90}?(?:,\s*|\s+(?=(?:i|we)\b))'
)
REFUSAL = re.compile(
    r"^(?:i|we)\s+(?:do not|don't|will not|won't|can't|cannot|refuse to|decline to)\b"
)
POSITIVE_CLAUSE = re.compile(
    r"(?:[,;]\s*(?:but\s+|then\s+)?|\s+(?:and(?: then)?|then|but)\s+)(?=(?:i|we)\b)|"
    r"[,;]\s*(?:just|instead)\s+|\s+but\s+"
)
PREFERENCE = re.compile(r"^(?:i'd|we'd|i would|we would) rather\s+([^.!?]{1,100}?)\s+than\s+")
MIN_EVIDENCE = 0.32
ALTERNATE_EVIDENCE = 0.24
CONFIDENT_READING = 0.50
MIN_MARGIN = 0.15
CORRECTION_WEIGHT = 1.22


def _clean(action):
    normalized = unicodedata.normalize("NFKC", action).casefold().replace("’", "'")
    return " ".join(normalized.split()).rstrip(".!?")


def _stated_action(action):
    # Leave ambiguous coordinated refusals such as "I don't run or hide"
    # negated. Only an explicit change of clause or a contrast marks a move.
    if intro := INTRO_ALTERNATIVE.match(action):
        return action[intro.end():]
    if preference := PREFERENCE.match(action):
        return preference.group(1)
    if REFUSAL.match(action):
        if clause := POSITIVE_CLAUSE.search(QUOTED_SPEECH.sub(lambda m: " " * len(m[0]), action)):
            return action[clause.end():]
    return action


def _stem(word):
    word = word.removesuffix("'s")
    if len(word) > 4 and word.endswith(("ing", "ed")):
        word = word[:-3] if word.endswith("ing") else word[:-2]
        if len(word) > 2 and word.endswith(("bb", "dd", "gg", "mm", "nn", "pp", "rr", "tt")):
            word = word[:-1]
    elif len(word) > 4 and word.endswith("ies"):
        word = word[:-3] + "y"
    elif len(word) > 4 and word.endswith(("ches", "shes", "sses", "xes", "zes")):
        word = word[:-2]
    elif len(word) > 3 and word.endswith("s") and not word.endswith("ss"):
        word = word[:-1]
    return word[:-1] if len(word) > 3 and word.endswith("e") else word


def _features(action):
    words = []
    negated = False
    for token in WORD_OR_BOUNDARY.findall(action)[:64]:
        if token in NEGATIONS:
            negated = True
        elif token in {".", ",", "!", "?", ";", ":", "but", "then"}:
            negated = False
        elif token not in STOP_WORDS:
            stem = _stem(token)
            words.append(f"!{stem}" if negated else stem)

    features = {("word", word): 1.0 for word in words}
    features.update({("pair", left, right): 0.7 for left, right in zip(words, words[1:])})
    if words:
        first_action = next((word for word in words if word not in _STEMMED_MODIFIERS), words[0])
        features[("first", first_action)] = 2.5
    if action.startswith(('"', '“')):
        features[("speech",)] = 2.5
    norm = math.sqrt(sum(weight * weight for weight in features.values()))
    return {feature: weight / norm for feature, weight in features.items()}


_STEMMED_MODIFIERS = frozenset(map(_stem, LEADING_MODIFIERS))
_SEEDS = {
    _clean(example): (intent, _features(_clean(example)), 1.0)
    for intent, examples in EXAMPLES.items()
    for example in examples
}
_EXPLICIT_CUES = {
    next(feature for feature in vector if feature[0] == "first"): intent
    for example, (intent, vector, _) in _SEEDS.items() if example.isalpha()
}
_CUE_LABELS = defaultdict(set)
for intent, vector, _ in _SEEDS.values():
    for feature in vector:
        if feature[0] == "first":
            _CUE_LABELS[feature].add(intent)


def _training_examples(corrections):
    training = _SEEDS.copy()
    for example, intent in corrections or ():
        if isinstance(example, str) and intent in EXAMPLES:
            normalized = _clean(example)
            if normalized:
                training[normalized] = (intent, _features(_stated_action(normalized)), CORRECTION_WEIGHT)
    return training


def _rank(query, training):
    features = _features(query)
    lead = next((feature for feature in features if feature[0] == "first"), None)
    cue = _EXPLICIT_CUES.get(lead)
    neighbors = defaultdict(list)
    for intent, vector, weight in training.values():
        matches = [feature for feature in features if feature in vector]
        if not matches:
            continue
        matching_words = sum(feature[0] == "word" for feature in matches)
        shared_lead = lead is not None and lead in matches
        corrected = weight == CORRECTION_WEIGHT
        trusted_lead = cue == intent or (corrected and shared_lead and len(_CUE_LABELS.get(lead, ())) <= 1)
        if corrected and not shared_lead and (matching_words < 2 or (cue is not None and cue != intent)):
            # Learning a new way to act should not reinterpret unrelated moves that mention the same person or place.
            weight = 0.55
        similarity = sum(features[feature] * vector[feature] for feature in matches)
        if shared_lead and not trusted_lead and matching_words < 2:
            # A phrase such as "make for the docks" teaches a phrase, not that every "make" means travel.
            similarity -= 0.85 * features[lead] * vector[lead]
        context_weight = 1.0 + 0.1 * min(3, max(0, matching_words - 1))
        neighbors[intent].append(similarity * weight * context_weight)

    scores = {}
    for intent, matches in neighbors.items():
        strongest, *support = sorted(matches, reverse=True)[:3]
        scores[intent] = strongest + 0.08 * sum(support)
    return sorted(scores.items(), key=lambda item: item[1], reverse=True)


def _compound_intents(query, training):
    if query.startswith(('"', '“')):
        return []
    parts = SEQUENCES.split(QUOTED_SPEECH.sub(" ", query))
    if len(parts) < 2:
        return []
    intents = []
    for part in parts[:4]:
        part = _clean(part.strip(",; "))
        exact = training.get(part)
        ranked = _rank(part, training) if exact is None else [(exact[0], 1.0)]
        if ranked and ranked[0][0] != "other" and ranked[0][1] >= CONFIDENT_READING:
            intents.append(ranked[0][0])
    return list(dict.fromkeys(intents))


def classify(action: str, corrections: list[tuple[str, str]] | None = None) -> dict:
    """Classify with distance-weighted nearest neighbors and flag uncertain readings.

    Corrections are labeled examples in oldest-first order. A newer label replaces
    an older example for the same wording. Confidence is a measure of local evidence.
    """
    query = _clean(action)
    training = _training_examples(corrections)
    if query in training:
        return {"intent": training[query][0], "confidence": 1.0, "alternate": None, "needs_clarification": False}

    query = _stated_action(query)
    ranked = _rank(query, training)
    if not ranked:
        return {"intent": "other", "confidence": 0.0, "alternate": None, "needs_clarification": True}
    best, evidence = ranked[0]
    alternate, alternate_evidence = ranked[1] if len(ranked) > 1 else (None, 0.0)
    margin = evidence - alternate_evidence
    confidence = round(min(1.0, 0.70 * evidence + 0.30 * margin), 2)
    compound = _compound_intents(query, training)
    if len(compound) > 1:
        return {"intent": compound[0], "confidence": confidence, "alternate": compound[1], "needs_clarification": True}
    if evidence < MIN_EVIDENCE:
        candidate = next((intent for intent, score in ranked if intent != "other" and score >= ALTERNATE_EVIDENCE), None)
        return {"intent": "other", "confidence": confidence, "alternate": candidate, "needs_clarification": True}
    clarification = best == "other" or confidence < CONFIDENT_READING or margin < MIN_MARGIN
    if alternate_evidence < ALTERNATE_EVIDENCE:
        alternate = None
    return {"intent": best, "confidence": confidence, "alternate": alternate, "needs_clarification": clarification}
