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
        if "upvotes" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE complaints ADD COLUMN upvotes INTEGER NOT NULL DEFAULT 0"))


def get_db(request: Request) -> Generator[Session, None, None]:
    """FastAPI dependency yielding a database session per request."""
    session_factory: sessionmaker[Session] = request.app.state.session_factory
    db = session_factory()
    try:
        yield db
    finally:
        db.close()
