r"""Seed PostgreSQL (or configured DB) with departments, demo officers, and sample complaints.

Run from backend/:  ..\.venv\Scripts\python.exe scripts\seed_db.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import get_settings
from app.db.base import Base, create_db_engine, create_session_factory
from app.db.seed import DEMO_OFFICERS, DEMO_PASSWORD, seed_demo_data
from app.domain.topics import load_topics


def main() -> None:
    settings = get_settings()
    topics = load_topics(settings.topics_file)
    engine = create_db_engine(settings.database_url)
    Base.metadata.create_all(bind=engine)
    SessionLocal = create_session_factory(engine)
    with SessionLocal() as db:
        result = seed_demo_data(db, topics)
    engine.dispose()
    print(f"Database: {settings.database_url.split('@')[-1]}")
    print(f"Seeded: {result}")
    print(f"Demo password for all officer accounts: {DEMO_PASSWORD}")
    for email, name, role, dept_id, _ in DEMO_OFFICERS:
        print(f"  - {email} ({role}, dept={dept_id or 'all'}) — {name}")


if __name__ == "__main__":
    main()
