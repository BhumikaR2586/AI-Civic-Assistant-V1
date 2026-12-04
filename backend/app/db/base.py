from collections.abc import Generator

from fastapi import Request
from sqlalchemy import Engine, create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import StaticPool


class Base(DeclarativeBase):
    """Shared SQLAlchemy ORM declarative base."""


def create_db_engine(database_url: str) -> Engine:
    """Create a SQLAlchemy engine tuned for SQLite (dev/test) or PostgreSQL."""
    if database_url.startswith("sqlite"):
        kwargs: dict = {"connect_args": {"check_same_thread": False}}
        if database_url.endswith(":memory:") or ":memory:" in database_url:
            kwargs["poolclass"] = StaticPool
        return create_engine(database_url, future=True, **kwargs)
    return create_engine(database_url, future=True, pool_pre_ping=True)


def create_session_factory(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def ensure_schema_columns(engine: Engine) -> None:
    """Add incremental columns to existing tables safely across SQLite and PostgreSQL."""
    insp = inspect(engine)
    if "complaints" in insp.get_table_names():
        cols = {c["name"] for c in insp.get_columns("complaints")}
        migrations = (
            ("upvotes", "ALTER TABLE complaints ADD COLUMN upvotes INTEGER NOT NULL DEFAULT 0"),
            ("linked_to_complaint_id", "ALTER TABLE complaints ADD COLUMN linked_to_complaint_id INTEGER REFERENCES complaints(id)"),
            ("predicted_topic_id", "ALTER TABLE complaints ADD COLUMN predicted_topic_id VARCHAR(64)"),
            ("prediction_confidence", "ALTER TABLE complaints ADD COLUMN prediction_confidence FLOAT"),
            ("needs_review", "ALTER TABLE complaints ADD COLUMN needs_review BOOLEAN NOT NULL DEFAULT FALSE"),
        )
        missing_ddl = [ddl for col_name, ddl in migrations if col_name not in cols]
        if missing_ddl:
            with engine.begin() as conn:
                for ddl in missing_ddl:
                    conn.execute(text(ddl))


def get_db(request: Request) -> Generator[Session, None, None]:
    """FastAPI dependency yielding a database session per request."""
    session_factory: sessionmaker[Session] = request.app.state.session_factory
    db = session_factory()
    try:
        yield db
    finally:
        db.close()
