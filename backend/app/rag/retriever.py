"""Hybrid keyword + optional Gemini-embedding RAG retriever over verified guides."""

import logging
import math
import re
from dataclasses import dataclass
from pathlib import Path

from google import genai

from app.domain.service_catalog import ServiceCatalog

logger = logging.getLogger("app.rag")

_TOKEN_RE = re.compile(r"[\w\u0900-\u097F]+", re.UNICODE)


@dataclass
class GuideChunk:
    id: str
    title: str
    text: str
    source_url: str
    topic_id: str | None = None
    service_id: str | None = None


def _tokens(text: str) -> list[str]:
    return [t.lower() for t in _TOKEN_RE.findall(text) if len(t) > 1]


def _cosine(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return dot / (na * nb)


class HybridRetriever:
    def __init__(
        self,
        guides_dir: Path,
        catalog: ServiceCatalog,
        *,
        allow_unverified: bool = True,
        api_key: str = "",
        embedding_model: str = "gemini-embedding-001",
    ):
        self._chunks: list[GuideChunk] = []
        self._chunk_tokens: list[set[str]] = []
        self._vectors: list[list[float]] | None = None
        self._embedding_model = embedding_model
        self._client = genai.Client(api_key=api_key.strip()) if api_key.strip() else None

        self._load_catalog_chunks(catalog, allow_unverified)
        if guides_dir.is_dir():
            self._load_markdown_guides(guides_dir)
        self._chunk_tokens = [set(_tokens(f"{c.title} {c.text}")) for c in self._chunks]

    def _load_catalog_chunks(self, catalog: ServiceCatalog, allow_unverified: bool) -> None:
        for s in catalog.all():
            if not (s.verified or allow_unverified):
                continue
            lines = [
                f"Service: {s.name}",
                f"Authority: {s.authority} ({s.jurisdiction})",
                f"Official URL: {s.official_url}",
            ]
            if s.summary:
                lines.append(f"Summary: {s.summary}")
            if s.sub_services:
                lines.append("Sub-services: " + ", ".join(s.sub_services))
            if s.required_documents:
                lines.append("Required documents:\n" + "\n".join(f"- {d}" for d in s.required_documents))
            if s.fees:
                lines.append(f"Fees: {s.fees}")
            if s.processing_time:
                lines.append(f"Processing time: {s.processing_time}")
            if s.steps:
                lines.append("Steps:\n" + "\n".join(f"{i+1}. {st}" for i, st in enumerate(s.steps)))
            self._chunks.append(
                GuideChunk(
                    id=f"service:{s.id}",
                    title=s.name,
                    text="\n".join(lines),
                    source_url=s.official_url,
                    topic_id=s.topic,
                    service_id=s.id,
                )
            )

    def _load_markdown_guides(self, guides_dir: Path) -> None:
        for path in sorted(guides_dir.glob("*.md")):
            raw = path.read_text(encoding="utf-8")
            source_url = ""
            for line in raw.splitlines()[:6]:
                if line.lower().startswith("source:"):
                    source_url = line.split(":", 1)[1].strip()
                    break
            sections = re.split(r"(?m)^##\s+", raw)
            doc_title = sections[0].splitlines()[0].lstrip("# ").strip() if sections else path.stem
            for idx, sec in enumerate(sections):
                sec = sec.strip()
                if not sec:
                    continue
                first_line = sec.splitlines()[0].lstrip("# ").strip()
                title = doc_title if idx == 0 else f"{doc_title} — {first_line}"
                self._chunks.append(
                    GuideChunk(
                        id=f"guide:{path.stem}:{idx}",
                        title=title,
                        text=sec,
                        source_url=source_url,
                    )
                )

    def _ensure_embeddings(self) -> None:
        if self._vectors is not None or self._client is None or not self._chunks:
            return
        try:
            texts = [f"{c.title}\n{c.text[:1500]}" for c in self._chunks]
            resp = self._client.models.embed_content(
                model=self._embedding_model,
                contents=texts,
            )
            self._vectors = [list(e.values) for e in resp.embeddings]
        except Exception as exc:
            logger.warning("Gemini embedding indexing skipped, using lexical search: %s", exc)
            self._vectors = None

    def retrieve(self, query: str, top_k: int = 6) -> list[GuideChunk]:
        if not self._chunks:
            return []
        q_tokens = set(_tokens(query))
        lex_scores: list[float] = []
        for idx, c_toks in enumerate(self._chunk_tokens):
            overlap = len(q_tokens & c_toks)
            title_hits = sum(1 for tok in q_tokens if tok in self._chunks[idx].title.lower())
            lex_scores.append(overlap + 1.5 * title_hits)

        max_lex = max(lex_scores) if lex_scores else 1.0
        norm_lex = [s / max_lex if max_lex > 0 else 0.0 for s in lex_scores]

        sem_scores = [0.0] * len(self._chunks)
        if self._client is not None:
            self._ensure_embeddings()
            if self._vectors is not None and len(self._vectors) == len(self._chunks):
                try:
                    q_resp = self._client.models.embed_content(
                        model=self._embedding_model,
                        contents=query,
                    )
                    q_vec = list(q_resp.embeddings[0].values)
                    sem_scores = [_cosine(q_vec, v) for v in self._vectors]
                except Exception as exc:
                    logger.warning("Gemini query embedding failed: %s", exc)

        combined = [
            (0.6 * sem + 0.4 * lex if self._vectors else lex, idx)
            for idx, (sem, lex) in enumerate(zip(sem_scores, norm_lex))
        ]
        combined.sort(key=lambda pair: pair[0], reverse=True)
        return [self._chunks[idx] for score, idx in combined[:top_k] if score > 0 or self._vectors]
