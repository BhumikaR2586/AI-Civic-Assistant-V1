"""Text normalization helper for multilingual Mumbai civic complaint classification.

Applies general phonetic/spelling normalization for Romanized Hindi/Marathi and
common English typos while preserving Devanagari Unicode words intact.
"""

import re
import unicodedata

# General spelling / phonetic variant canonicalization for Romanized civic complaints.
_VARIANT_MAP: dict[str, str] = {
    # Streetlights typos / variants
    "streatlight": "streetlight",
    "streatlights": "streetlights",
    "streat": "street",
    "streetlamp": "streetlight",
    "streetlamps": "streetlights",
    "diva": "diya",
    "dive": "diya",
    "andhara": "andhera",
    "andhar": "andhera",
    "ratripasun": "ratri",
    "khambavarcha": "khamba",
    "khambavar": "khamba",
    # Roads & potholes typos / variants
    "potehole": "pothole",
    "poteholes": "potholes",
    "pothol": "pothole",
    "pothols": "potholes",
    "khada": "khadda",
    "khadde": "khadda",
    "khaddya": "khadda",
    "khaddyat": "khadda",
    "gadha": "khadda",
    "gadhe": "khadda",
    "gaddha": "khadda",
    "rasta": "rasta",
    "rastyacha": "rasta",
    "rastyachya": "rasta",
    "rastyavar": "rasta",
    "rastyavaril": "rasta",
    "rastyamadhe": "rasta",
    "sadak": "rasta",
    "tutla": "toot",
    "tutlya": "toot",
    "ukhadla": "ukhad",
    "farshya": "footpath",
    # Drainage typos / variants
    "loging": "logging",
    "waterlog": "waterlogging",
    "waterloged": "waterlogged",
    "waterloging": "waterlogging",
    "naali": "naali",
    "nali": "naali",
    "nalya": "naali",
    "nalyacha": "naali",
    "nalyat": "naali",
    "nalyatun": "naali",
    "nala": "naali",
    "gatar": "gatar",
    "gatarch": "gatar",
    "gatarachya": "gatar",
    "gutar": "gatar",
    "saandpani": "saandpani",
    "zakan": "dhakkan",
    "jhakan": "dhakkan",
    "paaus": "paus",
    "baarish": "barish",
    "pavsane": "paus",
    "pavsach": "paus",
    "pavsach": "paus",
    "pavsat": "paus",
    # Solid waste typos / variants
    "garbge": "garbage",
    "garbej": "garbage",
    "kachara": "kachra",
    "kachrya": "kachra",
    "kachryachya": "kachra",
    "kachryachi": "kachra",
    "kacharakundi": "kachrakundi",
    "kuda": "kachra",
    "kooda": "kachra",
    "gandagi": "gandagi",
    "durgandhi": "badbu",
    "badboo": "badbu",
    "uchla": "uchal",
    "uchalla": "uchal",
    "uchalat": "uchal",
    # Water supply typos / variants
    "watr": "water",
    "watter": "water",
    "presure": "pressure",
    "paani": "pani",
    "panyacha": "pani",
    "panyache": "pani",
    "nalala": "nal",
    "nalach": "nal",
    "nalacha": "nal",
    "gadhul": "gadhul",
    "puravatha": "supply",
    "puravthyacha": "supply",
    "nhai": "nahi",
    "nahin": "nahi",
    "bohot": "bahut",
    "bhot": "bahut",
    "zala": "zala",
    "jhala": "zala",
    "jhalay": "zala",
}

_PUNCT_EDGE_RE = re.compile(
    r"^[\s!\"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~।॥…–—]+|[\s!\"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~।॥…–—]+$"
)
_ASCII_WORD_RE = re.compile(r"^[a-z]+$")


def normalize_complaint_text(text: str) -> str:
    """Normalize casing, whitespace, punctuation, and Romanized variants while preserving Devanagari."""
    if not text:
        return ""
    cleaned = unicodedata.normalize("NFKC", text).lower()
    cleaned = cleaned.replace("।", " ").replace("'", " ").replace("’", " ")
    tokens: list[str] = []
    for raw in cleaned.split():
        tok = _PUNCT_EDGE_RE.sub("", raw)
        if not tok:
            continue
        if _ASCII_WORD_RE.match(tok):
            if tok in _VARIANT_MAP:
                tok = _VARIANT_MAP[tok]
            else:
                # Collapse repeated Romanized vowels (aa->a, ee->i, oo->u) then re-check variants
                collapsed = tok.replace("aa", "a").replace("ee", "i").replace("oo", "u")
                tok = _VARIANT_MAP.get(collapsed, collapsed)
        tokens.append(tok)
    return " ".join(tokens)
