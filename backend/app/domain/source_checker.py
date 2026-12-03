"""Reusable polite URL & robots.txt verifier for cataloged official sources."""

import asyncio
import urllib.robotparser as rp
from urllib.parse import urlsplit

import httpx
from pydantic import BaseModel

from app.domain.channel_catalog import ChannelCatalog
from app.domain.service_catalog import ServiceCatalog

UA = "CivicAssistantStudentProject/0.1 (source verification)"


class SourceCheckItem(BaseModel):
    url: str
    status_code: int | None = None
    ok: bool
    robots_allowed: bool
    final_host: str | None = None
    error: str | None = None


def collect_catalog_urls(catalog: ServiceCatalog, channels: ChannelCatalog) -> list[str]:
    urls = {s.official_url for s in catalog.all() if s.official_url}
    urls.update(c.url for c in channels.all() if c.url)
    return sorted(urls)


async def _robots_allowed(client: httpx.AsyncClient, url: str) -> bool:
    parts = urlsplit(url)
    parser = rp.RobotFileParser()
    try:
        r = await client.get(f"{parts.scheme}://{parts.netloc}/robots.txt")
        parser.parse(r.text.splitlines() if r.status_code == 200 else [])
    except httpx.HTTPError:
        parser.parse([])
    return parser.can_fetch(UA, url)


async def check_catalog_urls(
    catalog: ServiceCatalog,
    channels: ChannelCatalog,
    *,
    delay_seconds: float = 0.25,
) -> list[SourceCheckItem]:
    urls = collect_catalog_urls(catalog, channels)
    results: list[SourceCheckItem] = []
    async with httpx.AsyncClient(
        headers={"User-Agent": UA}, timeout=10.0, follow_redirects=True
    ) as client:
        for url in urls:
            try:
                robots_ok = await _robots_allowed(client, url)
                r = await client.get(url)
                final_host = urlsplit(str(r.url)).netloc
                results.append(
                    SourceCheckItem(
                        url=url,
                        status_code=r.status_code,
                        ok=200 <= r.status_code < 400,
                        robots_allowed=robots_ok,
                        final_host=final_host,
                    )
                )
            except httpx.HTTPError as exc:
                results.append(
                    SourceCheckItem(
                        url=url,
                        status_code=None,
                        ok=False,
                        robots_allowed=True,
                        error=type(exc).__name__,
                    )
                )
            if delay_seconds > 0:
                await asyncio.sleep(delay_seconds)
    return results
