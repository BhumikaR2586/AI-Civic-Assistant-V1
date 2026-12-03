r"""Seed PostgreSQL (or configured DB) with departments, demo officers, and sample complaints.

Run from backend/:  ..\.venv\Scripts\python.exe scripts\seed_db.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import get_settings
from app.db.base import Base, create_db_engine, create_session_factory
from app.db.seed import DEMO_OFFICERS, seed_demo_data
from app.domain.topics import load_topics


def main() -> None:
    include_samples = "--with-samples" in sys.argv
    settings = get_settings()
    topics = load_topics(settings.topics_file)
    engine = create_db_engine(settings.database_url)
    Base.metadata.create_all(bind=engine)
    SessionLocal = create_session_factory(engine)
    with SessionLocal() as db:
        result = seed_demo_data(db, topics, include_sample_complaints=include_samples)
    engine.dispose()
    print(f"Database: {settings.database_url.split('@')[-1]}")
    print(f"Seeded: {result}")
    for email, name, role, dept_id, _ in DEMO_OFFICERS:
        print(f"  - {email} ({role}, dept={dept_id or 'all'}) — {name}")


if __name__ == "__main__":
    main()
