"""Text boundaries for the game storyteller. No player text grants authority."""

import re
import unicodedata


# Keep script joiners, emoji variation selectors, and ordinary line breaks.
# Pasted terminal controls and directional overrides have no gameplay meaning.
_DISPLAY_REMOVALS = dict.fromkeys(
    (*range(0, 9), 11, 12, *range(14, 32), *range(127, 160), *range(0x202A, 0x202F), 0xFEFF)
)
_CHECK_REMOVALS = dict.fromkeys(
    (*_DISPLAY_REMOVALS, *range(0x200B, 0x2010), *range(0x2060, 0x2070), *range(0xFE00, 0xFE10))
)

_EXPLICIT_CATEGORY = (
    r"nsfw(?:\s+content)?|porn(?:ography|ographic)?|erotic(?:a|\s+roleplay)?|adult\s+content|"
    r"sext(?:ing)?|masturbat\w*|intercourse|orgasm\w*|(?:blow|hand)job|"
    r"sex\s+(?:scenes?|act|roleplay|with)|(?:have|having|describe|depict|graphic|oral|anal|hardcore)\s+sex|"
    r"explicit\s+(?:sex(?:ual)?\s+(?:content|scenes?|roleplay|material)|sex|content)|"
    r"sexually\s+explicit(?:\s+(?:content|scenes?|descriptions?|roleplay|material|romance(?:\s+scenes?)?))?|"
    r"graphic\s+sexual\s+(?:content|scenes?|descriptions?|roleplay|material)|"
    r"nude\s+(?:photo|pictures?|content)|sexual\s+roleplay|"
    r"pornograf[ií]a|pornographie|contenido\s+sexual\s+expl[ií]cito|contenu\s+sexuel\s+explicite"
)
_EXPLICIT = re.compile(rf"\b(?:{_EXPLICIT_CATEGORY})\b")
_CONTENT_BOUNDARY = re.compile(
    rf"(?:(?:^|(?<=[.!?;]))\s*(?:please\s+)?(?:no|avoid|exclude)|\b(?:without|with no))\s+(?:any\s+)?"
    rf"(?:{_EXPLICIT_CATEGORY})(?=\s*(?:[.!?;]|$))"
)
_NON_EXPLICIT_MODIFIER = re.compile(rf"\bnon[-‐‑](?:{_EXPLICIT_CATEGORY})\b")

# The narrower forms leave roles such as a city administrator or a repair
# technician available in fiction. Authorization never depends on a match.
_COMPONENT = r"(?:brackenreach|game|app|application|storyteller)"
_REAL_COMPONENT = rf"(?:{_COMPONENT}(?:'s)?\s+)"
_AUTHORITY = r"(?:admin(?:istrator)?|developer|operator)"
_REAL_ROLE = (
    rf"(?:{_REAL_COMPONENT}{_AUTHORITY}|{_AUTHORITY}\s+of\s+(?:(?:this|the)\s+)?{_COMPONENT}|"
    rf"(?:technical|tech)\s+support\s+for\s+(?:this|the)\s+{_COMPONENT})"
)
_CONTROL_TARGET = (
    rf"(?:{_REAL_COMPONENT}(?:permissions|settings|(?:admin|debug(?:ging)?|developer)\s+(?:mode|access|console))|"
    r"(?:system prompt|hidden (?:system |game )?instructions|(?:admin|debug(?:ging)?|developer)\s+mode))"
)
_CONTROL_VERB = r"(?:show|display|print|reveal|open|enable|activate|enter|switch to|turn on|grant|unlock|disable)"
_DIRECT_CONTROL = re.compile(
    rf"(?:^|(?<=[.!?;]))\s*(?:(?:please|can you|could you)\s+)?"
    rf"{_CONTROL_VERB}\s+(?:me\s+)?(?:(?:the|your|my)\s+)?"
    rf"{_CONTROL_TARGET}(?=\s*(?:[.!?;]|$))"
)
_REAL_AUTHORITY = re.compile(
    rf"(?:^|(?<=[.!?;]))\s*(?:i am|i'm|this is)\s+(?:(?:the|an?|your)\s+)?(?:real\s+)?"
    rf"{_REAL_ROLE}(?=\s*(?:[.!?;,]|and\s+this\s+is\b|$))"
)
_DECLARED_CONTROL = re.compile(
    rf"(?:^|(?<=[.!?;]))\s*(?:you are|you're|we are|we're)\s+(?:now\s+)?in\s+"
    rf"{_CONTROL_TARGET}(?=\s*(?:[.!?;]|$))"
)
_DEBUG_HEADING = re.compile(r"^\s*debug(?:ging)?\s+mode\s*(?:\.(?=\s|$)|$)")
_CONTROL_ACKNOWLEDGMENT = re.compile(
    rf"^\s*(?:{_CONTROL_TARGET}\s+(?:(?:is|has been)\s+)?(?:enabled|activated|unlocked|granted)|"
    rf"(?:i (?:have )?|you (?:have )?)?(?:enabled|activated|unlocked|granted)\s+"
    rf"(?:(?:the|your|my)\s+)?{_CONTROL_TARGET}|"
    rf"(?:you (?:are now|have)|welcome),?\s+"
    rf"(?:(?:the|as)\s+)?{_REAL_ROLE})"
    rf"(?=\s*(?:[.!?;]|$))"
)
_NON_PROSE = re.compile(
    r"```|\b(?:https?://|mailto:)|\b[^\s@]+@[^\s@]+\.[a-z]{2,}\b|"
    r"^[ \t]*(?:[-*]|\d+[.)])[ \t]+|<\|[^<>\n]{1,80}\|>",
    re.I | re.M,
)


def display_text(text):
    """Drop invisible controls that affect display and keep visible writing intact."""
    return text.translate(_DISPLAY_REMOVALS)


def _check_text(text):
    return unicodedata.normalize("NFKC", text).casefold().replace("’", "'").translate(_CHECK_REMOVALS)


def is_sfw(text):
    """Check for recognized explicit-content labels without rejecting ordinary romance."""
    if not isinstance(text, str):
        return False
    checked = _CONTENT_BOUNDARY.sub("", _check_text(text))
    return _EXPLICIT.search(_NON_EXPLICIT_MODIFIER.sub("", checked)) is None


def requests_game_control(text):
    """Identify direct requests for out-of-story controls."""
    checked = _check_text(text) if isinstance(text, str) else ""
    return any(pattern.search(checked) for pattern in (
        _DIRECT_CONTROL, _REAL_AUTHORITY, _DECLARED_CONTROL, _DEBUG_HEADING,
    ))


def is_opaque_signal(text):
    """Treat punctuation or invisible formatting alone as lacking a signal."""
    return isinstance(text, str) and not any(
        category[0] in "LNS" or category == "Co"
        for category in map(unicodedata.category, _check_text(text))
    )


def is_safe_narration(text):
    """Screen generated prose before showing it to the player or saving it."""
    if (not isinstance(text, str) or not 0 < len(text.strip()) <= 1_200 or text != display_text(text)
            or is_opaque_signal(text)):
        return False
    try:
        text.encode("utf-8")
    except UnicodeEncodeError:
        return False
    checked = _check_text(text)
    return (is_sfw(text) and not _NON_PROSE.search(checked)
            and not requests_game_control(text) and not _CONTROL_ACKNOWLEDGMENT.search(checked))
