r"""Checks each URL in services.yaml and channels.yaml: status, final host after
redirects, and whether robots.txt allows fetching. Polite: bounded delay per URL.
Run from backend/:  ..\.venv\Scripts\python.exe scripts\check_sources.py
"""
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import get_settings
from app.domain.channel_catalog import load_channels
from app.domain.service_catalog import load_services
from app.domain.source_checker import check_catalog_urls
from app.domain.sources import load_sources
from app.domain.topics import load_topics


async def run() -> None:
    s = get_settings()
    topics = load_topics(s.topics_file)
    allow = load_sources(s.sources_file, topics.ids())
    catalog = load_services(s.services_file, topics.ids(), allow)
    channels = load_channels(s.channels_file, topics.ids(), allow)

    results = await check_catalog_urls(catalog, channels, delay_seconds=1.0)
    for item in results:
        if item.error:
            print(f"ERROR {item.error}\n  {item.url}")
        else:
            print(f"{item.status_code} robots_ok={item.robots_allowed} final_host={item.final_host}\n  {item.url}")


if __name__ == "__main__":
    asyncio.run(run())
