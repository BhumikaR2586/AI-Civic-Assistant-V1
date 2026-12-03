"""Approximate BMC ward lookup by coordinates or locality keywords."""

from math import hypot

# Representative coordinates for Mumbai BMC wards (centroid approximations)
MUMBAI_WARDS: list[dict] = [
    {"ward": "A", "area": "Colaba / Fort", "lat": 18.9220, "lng": 72.8315, "aliases": ["colaba", "fort", "cuffe parade", "nariman point", "churchgate", "marine lines"]},
    {"ward": "B", "area": "Dongri / Masjid", "lat": 18.9540, "lng": 72.8370, "aliases": ["dongri", "masjid", "mohammad ali"]},
    {"ward": "C", "area": "Kalbadevi / Bhuleshwar", "lat": 18.9480, "lng": 72.8260, "aliases": ["kalbadevi", "bhuleshwar", "charni road"]},
    {"ward": "D", "area": "Malabar Hill / Grant Road", "lat": 18.9630, "lng": 72.8080, "aliases": ["malabar hill", "grant road", "tardeo", "girgaon", "breach candy"]},
    {"ward": "E", "area": "Byculla / Mazgaon", "lat": 18.9760, "lng": 72.8350, "aliases": ["byculla", "mazgaon", "mumbai central", "agripada"]},
    {"ward": "F/South", "area": "Parel / Lalbaug", "lat": 19.0020, "lng": 72.8420, "aliases": ["parel", "lalbaug", "sewri", "lower parel"]},
    {"ward": "F/North", "area": "Matunga / Sion", "lat": 19.0330, "lng": 72.8580, "aliases": ["matunga", "sion", "wadala", "kings circle"]},
    {"ward": "G/South", "area": "Worli / Prabhadevi", "lat": 19.0110, "lng": 72.8220, "aliases": ["worli", "prabhadevi", "elphinstone"]},
    {"ward": "G/North", "area": "Dadar / Mahim / Dharavi", "lat": 19.0260, "lng": 72.8430, "aliases": ["dadar", "mahim", "dharavi", "shivaji park"]},
    {"ward": "H/West", "area": "Bandra West / Khar / Santacruz West", "lat": 19.0600, "lng": 72.8340, "aliases": ["bandra west", "bandra", "khar", "pali hill", "linking road", "santacruz west"]},
    {"ward": "H/East", "area": "Bandra East / BKC / Santacruz East", "lat": 19.0660, "lng": 72.8620, "aliases": ["bandra east", "bkc", "santacruz east", "vakola", "kalina"]},
    {"ward": "K/East", "area": "Andheri East / Jogeshwari East", "lat": 19.1150, "lng": 72.8680, "aliases": ["andheri east", "marol", "sakinaka", "chakala", "jogeshwari east", "seepz"]},
    {"ward": "K/West", "area": "Andheri West / Juhu / Versova", "lat": 19.1240, "lng": 72.8320, "aliases": ["andheri west", "andheri", "juhu", "versova", "lokhandwala", "dn nagar"]},
    {"ward": "L", "area": "Kurla / Saki Naka", "lat": 19.0720, "lng": 72.8850, "aliases": ["kurla", "chunabhatti", "vidyavihar"]},
    {"ward": "M/East", "area": "Govandi / Mankhurd", "lat": 19.0540, "lng": 72.9220, "aliases": ["govandi", "mankhurd", "deonar"]},
    {"ward": "M/West", "area": "Chembur / Tilak Nagar", "lat": 19.0580, "lng": 72.8990, "aliases": ["chembur", "tilak nagar", "trombay"]},
    {"ward": "N", "area": "Ghatkopar / Vikhroli", "lat": 19.0860, "lng": 72.9120, "aliases": ["ghatkopar", "vikhroli", "pant nagar"]},
    {"ward": "P/South", "area": "Goregaon", "lat": 19.1640, "lng": 72.8490, "aliases": ["goregaon", "aarey"]},
    {"ward": "P/North", "area": "Malad", "lat": 19.1870, "lng": 72.8420, "aliases": ["malad", "marve", "orlem"]},
    {"ward": "R/South", "area": "Kandivali", "lat": 19.2050, "lng": 72.8460, "aliases": ["kandivali", "charkop", "thakur village"]},
    {"ward": "R/Central", "area": "Borivali", "lat": 19.2300, "lng": 72.8560, "aliases": ["borivali", "ic colony", "gorai"]},
    {"ward": "R/North", "area": "Dahisar", "lat": 19.2500, "lng": 72.8600, "aliases": ["dahisar"]},
    {"ward": "S", "area": "Bhandup / Powai / Kanjurmarg", "lat": 19.1320, "lng": 72.9220, "aliases": ["powai", "bhandup", "kanjurmarg", "hiranandani"]},
    {"ward": "T", "area": "Mulund", "lat": 19.1720, "lng": 72.9560, "aliases": ["mulund"]},
]


def detect_ward(
    location_text: str | None = None,
    latitude: float | None = None,
    longitude: float | None = None,
) -> str | None:
    """Resolve a BMC ward label from locality text or Mumbai coordinates."""
    if location_text:
        low = location_text.lower()
        for w in MUMBAI_WARDS:
            if any(alias in low for alias in w["aliases"]):
                return f"{w['ward']} ({w['area']})"
    if latitude is not None and longitude is not None:
        # Mumbai metro bounding box check
        if 18.85 <= latitude <= 19.35 and 72.75 <= longitude <= 73.05:
            nearest = min(
                MUMBAI_WARDS,
                key=lambda w: hypot(w["lat"] - latitude, w["lng"] - longitude),
            )
            return f"{nearest['ward']} ({nearest['area']})"
    return None
