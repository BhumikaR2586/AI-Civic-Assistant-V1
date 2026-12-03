from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.db.models import Complaint, ComplaintUpdate, Department, User
from app.domain.mumbai_wards import detect_ward
from app.domain.topics import TopicRegistry

DEPARTMENT_NAMES = {
    "solid_waste": "Solid Waste Management",
    "roads_potholes": "Roads & Traffic Engineering",
    "drainage": "Storm Water Drains (SWD)",
    "water_supply": "Hydraulic Engineering (Water Supply)",
    "streetlights": "Street Lighting & Electrical",
}

DEMO_OFFICERS = [
    ("roads.officer@civic.local", "Rajesh Kulkarni", "officer", "roads_potholes", "G/North (Dadar / Mahim / Dharavi)"),
    ("waste.officer@civic.local", "Sneha Deshmukh", "officer", "solid_waste", "K/West (Andheri West / Juhu / Versova)"),
    ("drainage.officer@civic.local", "Vikram Sawant", "officer", "drainage", "H/East (Bandra East / BKC / Santacruz East)"),
    ("water.officer@civic.local", "Priya Nair", "officer", "water_supply", "K/East (Andheri East / Jogeshwari East)"),
    ("lights.officer@civic.local", "Amitabh Joshi", "officer", "streetlights", "F/North (Matunga / Sion)"),
    ("admin@civic.local", "Civic Nodal Admin", "admin", None, None),
]

DEMO_PASSWORD = "officer123"

DEMO_COMPLAINTS = [
    ("roads_potholes", "Deep pothole near Dadar TT Circle", "Large water-filled pothole slowing traffic near the flyover ramp.", "Dadar TT Circle, Dr Babasaheb Ambedkar Road", "Opposite Swami Narayan Mandir", 19.0178, 72.8478, "submitted", "high", 2),
    ("roads_potholes", "Broken footpath tiles on Linking Road", "Uneven paver blocks causing pedestrians to trip near bus stop.", "Linking Road, Bandra West", "Near National College", 19.0626, 72.8355, "in_progress", "medium", 20),
    ("roads_potholes", "Cave-in near Andheri Subway", "Road surface sinking near subway entry creating traffic hazard.", "SV Road, Andheri West", "Andheri Subway entrance", 19.1197, 72.8464, "assigned", "high", 12),
    ("roads_potholes", "Potholes outside Powai IIT gate", "Multiple potholes on main carriageway after rains.", "Adi Shankaracharya Marg, Powai", "IIT Bombay Main Gate", 19.1334, 72.9133, "resolved", "medium", 72),
    ("solid_waste", "Garbage not collected for 3 days", "Overflowing community bin attracting stray animals.", "Juhu Tara Road, Santacruz West", "Near Juhu Garden", 19.0948, 72.8267, "submitted", "high", 5),
    ("solid_waste", "Illegal debris dumping near Lokhandwala", "Construction debris dumped beside residential lane.", "Lokhandwala Complex, Andheri West", "Back Road, 4th Cross Lane", 19.1422, 72.8253, "in_progress", "medium", 30),
    ("solid_waste", "Missed door-to-door collection in Chembur", "Waste collection van has not arrived since Monday.", "Sindhi Society, Chembur", "Near Chembur Gymkhana", 19.0522, 72.8995, "assigned", "low", 18),
    ("solid_waste", "Market waste pile-up at Matunga", "Vegetable waste uncleared outside market lane.", "Bhandarkar Road, Matunga East", "Matunga Flower Market", 19.0270, 72.8551, "resolved", "medium", 65),
    ("drainage", "Blocked stormwater drain near Kurla Station", "Stagnant foul water overflowing onto approach road.", "Station Road, Kurla West", "Near Kurla West Ticket Counter", 19.0658, 72.8794, "submitted", "high", 3),
    ("drainage", "Damaged manhole cover at Lower Parel", "Cracked iron manhole lid posing danger to two-wheelers.", "NM Joshi Marg, Lower Parel", "Opposite Phoenix Palladium", 18.9949, 72.8265, "in_progress", "high", 15),
    ("drainage", "Choked gutter in BKC approach lane", "Rainwater pooling due to plastic waste in drain inlet.", "G Block, Bandra Kurla Complex", "Near MMRDA Grounds", 19.0650, 72.8644, "assigned", "medium", 26),
    ("drainage", "Desilting needed at Sion Circle", "Nala silt buildup causing minor waterlogging.", "Sion Circle, Sion", "Near Sion Hospital", 19.0405, 72.8619, "resolved", "medium", 90),
    ("water_supply", "No water supply since morning in Marol", "Entire lane has had zero tap pressure since 6 AM.", "Marol Pipeline Road, Andheri East", "Near Marol Naka Metro", 19.1107, 72.8825, "submitted", "high", 4),
    ("water_supply", "Main pipeline leakage at Worli Sea Face", "Clean drinking water leaking continuously from valve.", "Khan Abdul Gaffar Khan Road, Worli", "Near Worli Dairy", 19.0074, 72.8152, "in_progress", "high", 10),
    ("water_supply", "Turbid water supply in Goregaon East", "Tap water appears muddy with slight odor.", "Film City Road, Goregaon East", "Near Gokuldham Market", 19.1670, 72.8656, "assigned", "medium", 22),
    ("water_supply", "Low pressure in Colaba lane", "Upper floor tanks not filling during morning supply window.", "Shahid Bhagat Singh Road, Colaba", "Near Colaba Causeway", 18.9154, 72.8295, "resolved", "low", 80),
    ("streetlights", "3 streetlights out on Marine Drive stretch", "Dark stretch along promenade footpath creating safety risk.", "Netaji Subhash Chandra Bose Road", "Near Pizza By The Bay", 18.9388, 72.8235, "submitted", "high", 6),
    ("streetlights", "Flickering LED pole at Ghatkopar East", "Streetlamp flickers and trips every few minutes.", "Tilak Road, Ghatkopar East", "Near Odeon Mall", 19.0785, 72.9080, "in_progress", "low", 28),
    ("streetlights", "Tilted streetlight pole in Borivali West", "Pole leaning slightly after vehicle scrape.", "Chandavarkar Road, Borivali West", "Near Borivali Station West", 19.2288, 72.8541, "assigned", "high", 14),
    ("streetlights", "Non-working lamp near Shivaji Park", "Corner lamp off for past 4 nights.", "Cadell Road, Dadar West", "Opposite Shivaji Park Maidan", 19.0282, 72.8384, "resolved", "medium", 55),
]


def sync_departments(db: Session, topics: TopicRegistry) -> None:
    """Ensure every complaint-enabled topic has a Department row."""
    changed = False
    for topic in topics.all():
        if not topic.complaint_enabled:
            continue
        existing = db.get(Department, topic.id)
        dept_name = DEPARTMENT_NAMES.get(topic.id, topic.name)
        if existing is None:
            db.add(
                Department(
                    id=topic.id,
                    name=dept_name,
                    names=topic.names,
                    description=topic.description,
                )
            )
            changed = True
    if changed:
        db.commit()


def seed_demo_data(
    db: Session, topics: TopicRegistry, *, include_sample_complaints: bool = False
) -> dict[str, int]:
    """Idempotently seed departments and officer accounts (and optional sample complaints for tests)."""
    sync_departments(db, topics)
    created_users = 0
    officers_by_dept: dict[str, User] = {}

    for email, full_name, role, dept_id, ward in DEMO_OFFICERS:
        user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
        if user is None:
            user = User(
                email=email,
                password_hash=hash_password(DEMO_PASSWORD),
                full_name=full_name,
                role=role,
                department_id=dept_id,
                ward=ward,
                is_active=True,
            )
            db.add(user)
            db.flush()
            created_users += 1
        if dept_id:
            officers_by_dept[dept_id] = user

    created_complaints = 0
    if include_sample_complaints:
        existing_demo_count = db.execute(
            select(Complaint.id).where(Complaint.is_demo.is_(True))
        ).first()
        if existing_demo_count is None:
            now = datetime.now(timezone.utc)
            for idx, item in enumerate(DEMO_COMPLAINTS, start=1):
                (
                    topic_id,
                    title,
                    desc,
                    loc_text,
                    landmark,
                    lat,
                    lng,
                    status,
                    priority,
                    hours_ago,
                ) = item
                officer = officers_by_dept.get(topic_id)
                created_at = now - timedelta(hours=hours_ago)
                resolved_at = created_at + timedelta(hours=14) if status == "resolved" else None
                ref = f"MCA-{now.year}-{1000 + idx:04d}"
                c = Complaint(
                    reference_no=ref,
                    topic_id=topic_id,
                    department_id=topic_id,
                    title=title,
                    description=desc,
                    location_text=loc_text,
                    landmark=landmark,
                    ward=detect_ward(loc_text, lat, lng),
                    latitude=lat,
                    longitude=lng,
                    status=status,
                    priority=priority,
                    language="en",
                    citizen_name="Mumbai Citizen",
                    assigned_officer_id=officer.id if status in ("assigned", "in_progress", "resolved") and officer else None,
                    is_demo=True,
                    created_at=created_at,
                    updated_at=resolved_at or created_at,
                    resolved_at=resolved_at,
                )
                db.add(c)
                db.flush()
                db.add(
                    ComplaintUpdate(
                        complaint_id=c.id,
                        actor_name="Mumbai Citizen",
                        actor_role="citizen",
                        old_status=None,
                        new_status="submitted",
                        note="Submitted via Mumbai Civic Assistant.",
                        created_at=created_at,
                    )
                )
                if status in ("assigned", "in_progress", "resolved") and officer:
                    db.add(
                        ComplaintUpdate(
                            complaint_id=c.id,
                            actor_name=officer.full_name,
                            actor_role="officer",
                            actor_user_id=officer.id,
                            old_status="submitted",
                            new_status="in_progress" if status != "assigned" else "assigned",
                            note="Assigned for ward field inspection.",
                            created_at=created_at + timedelta(hours=2),
                        )
                    )
                if status == "resolved" and officer:
                    db.add(
                        ComplaintUpdate(
                            complaint_id=c.id,
                            actor_name=officer.full_name,
                            actor_role="officer",
                            actor_user_id=officer.id,
                            old_status="in_progress",
                            new_status="resolved",
                            note="Work completed and verified on site.",
                            created_at=resolved_at,
                        )
                    )
                created_complaints += 1

    db.commit()
    return {"users_created": created_users, "complaints_created": created_complaints}
