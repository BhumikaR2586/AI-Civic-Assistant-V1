"""Hybrid keyword + optional Gemini-embedding RAG retriever over verified guides."""

import hashlib
import json
import logging
import math
import re
from dataclasses import dataclass
from pathlib import Path

from google import genai

from app.domain.service_catalog import ServiceCatalog

logger = logging.getLogger("app.rag")

_TOKEN_RE = re.compile(r"[\w\u0900-\u097F]+", re.UNICODE)

_STOPWORDS = frozenset({
    "the", "is", "are", "am", "was", "were", "be", "to", "of", "and", "or", "in", "on", "at",
    "for", "from", "with", "by", "as", "an", "my", "me", "i", "you", "your", "how", "what",
    "where", "when", "who", "which", "can", "do", "does", "did", "get", "make", "apply",
    "need", "needed", "required", "want", "tell", "about", "please", "online", "documents",
    "document", "guide", "details",
    # Common Hinglish / Marathi function words & verbs
    "kaise", "kaisa", "kaisi", "kasa", "kashi", "kay", "kya", "ke", "ka", "ki", "ko", "se",
    "me", "mein", "madhe", "sathi", "banaye", "banwana", "banvaycha", "banvayche", "kadhaycha",
    "kadhayla", "kadhayche", "chahiye", "lagta", "lagte", "lagtat", "milto", "milel", "kuthe",
    "kitna", "kitni", "kiti", "ahe", "hai", "hain", "batao", "bharaychi", "bharayche", "liye",
    "करना", "कैसे", "क्या", "कहाँ", "के", "लिए", "का", "की", "को", "में", "से", "है", "हैं",
    "कसा", "कशी", "कसे", "काय", "कुठे", "साठी", "आहे", "लागतात", "मिळतो", "मिळेल",
})


@dataclass
class GuideChunk:
    id: str
    title: str
    text: str
    source_url: str
    topic_id: str | None = None
    service_id: str | None = None


def _tokens(text: str) -> list[str]:
    return [
        t.lower()
        for t in _TOKEN_RE.findall(text)
        if len(t) > 1 and t.lower() not in _STOPWORDS
    ]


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
        cache_path: Path | None = None,
    ):
        self._chunks: list[GuideChunk] = []
        self._chunk_tokens: list[set[str]] = []
        self._vectors: list[list[float]] | None = None
        self._query_cache: dict[str, list[float]] = {}
        self.last_embed_ms: float = 0.0
        self.last_retrieve_ms: float = 0.0
        self._embedding_model = embedding_model
        self._cache_path = cache_path
        self._client = genai.Client(api_key=api_key.strip()) if api_key.strip() else None

        self._load_catalog_chunks(catalog, allow_unverified)
        if guides_dir.is_dir():
            self._load_markdown_guides(guides_dir)
        self._chunk_tokens = [set(_tokens(f"{c.title} {c.text}")) for c in self._chunks]
        self._idf = self._compute_idf()

    def _compute_idf(self) -> dict[str, float]:
        n = len(self._chunk_tokens)
        if n == 0:
            return {}
        df: dict[str, int] = {}
        for toks in self._chunk_tokens:
            for tok in toks:
                df[tok] = df.get(tok, 0) + 1
        return {tok: math.log((n + 1) / (cnt + 1)) + 1.0 for tok, cnt in df.items()}

    def _load_catalog_chunks(self, catalog: ServiceCatalog, allow_unverified: bool) -> None:
        for s in catalog.all():
            if not (s.verified or allow_unverified):
                continue
            lines = [
                f"Service: {s.name}",
                f"Authority: {s.authority} ({s.jurisdiction})",
                f"Official URL: {s.official_url}",
            ]
            if s.names:
                lines.append("Localized names: " + " | ".join(s.names.values()))
            if s.keywords:
                lines.append("Keywords: " + ", ".join(s.keywords))
            if s.summary:
                lines.append(f"Summary: {s.summary}")
            if s.summaries:
                lines.append("Localized summaries: " + " | ".join(s.summaries.values()))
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

    def _chunk_cache_key(self, chunk: GuideChunk) -> str:
        text = f"{chunk.title}\n{chunk.text[:1500]}"
        digest = hashlib.sha256(f"{self._embedding_model}\0{text}".encode("utf-8")).hexdigest()
        return f"{self._embedding_model}:{digest}"

    def _load_disk_cache(self) -> dict[str, list[float]]:
        if self._cache_path is None or not self._cache_path.is_file():
            return {}
        try:
            raw = json.loads(self._cache_path.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                return {
                    k: v
                    for k, v in raw.items()
                    if isinstance(k, str) and isinstance(v, list) and v
                }
        except Exception as exc:
            logger.warning("Failed to read embedding cache %s: %s", self._cache_path, exc)
        return {}

    def _save_disk_cache(self, cache: dict[str, list[float]]) -> None:
        if self._cache_path is None:
            return
        try:
            self._cache_path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self._cache_path.with_suffix(".tmp")
            tmp.write_text(json.dumps(cache), encoding="utf-8")
            tmp.replace(self._cache_path)
        except Exception as exc:
            logger.warning("Failed to write embedding cache %s: %s", self._cache_path, exc)

    def _ensure_embeddings(self) -> None:
        if self._vectors is not None or self._client is None or not self._chunks:
            return
        cache = self._load_disk_cache()
        keys = [self._chunk_cache_key(c) for c in self._chunks]
        missing_indices = [i for i, k in enumerate(keys) if k not in cache]

        if missing_indices:
            try:
                texts = [
                    f"{self._chunks[i].title}\n{self._chunks[i].text[:1500]}"
                    for i in missing_indices
                ]
                resp = self._client.models.embed_content(
                    model=self._embedding_model,
                    contents=texts,
                )
                for idx, emb in zip(missing_indices, resp.embeddings):
                    cache[keys[idx]] = list(emb.values)
                self._save_disk_cache(cache)
            except Exception as exc:
                logger.warning("Gemini embedding indexing skipped, using lexical search: %s", exc)
                self._vectors = None
                return

        self._vectors = [cache[k] for k in keys]

    def warmup(self) -> dict[str, int]:
        """Pre-load or compute chunk embeddings on startup."""
        if self._client is None or not self._chunks:
            return {"chunks": len(self._chunks), "cached": 0, "embedded": 0}
        before = len(self._load_disk_cache())
        self._ensure_embeddings()
        after = len(self._load_disk_cache()) if self._cache_path else (len(self._vectors or []))
        embedded_now = max(0, after - before) if self._cache_path else len(self._vectors or [])
        return {
            "chunks": len(self._chunks),
            "cached": len(self._vectors or []) - embedded_now if self._vectors else 0,
            "embedded": embedded_now if self._vectors else 0,
        }

    def warmup_queries(self, queries: list[str]) -> int:
        """Batch-embed unique queries into the in-memory query cache."""
        if self._client is None or not queries:
            return 0
        unique = [q for q in dict.fromkeys(queries) if q and q not in self._query_cache]
        if not unique:
            return 0
        try:
            resp = self._client.models.embed_content(
                model=self._embedding_model,
                contents=unique,
            )
            for q, emb in zip(unique, resp.embeddings):
                self._query_cache[q] = list(emb.values)
            return len(unique)
        except Exception as exc:
            logger.warning("Batch query embedding warmup failed: %s", exc)
            return 0

    def retrieve_with_scores(
        self,
        query: str,
        top_k: int = 6,
        *,
        semantic_weight: float = 0.6,
        lexical_weight: float = 0.4,
        mode: str = "hybrid",
    ) -> list[tuple[GuideChunk, float]]:
        import time as _time

        t_start = _time.perf_counter()
        self.last_embed_ms = 0.0
        self.last_retrieve_ms = 0.0
        if not self._chunks:
            return []
        q_tokens = set(_tokens(query))
        q_weight_total = sum(self._idf.get(tok, 1.0) for tok in q_tokens)
        lex_scores: list[float] = []
        for idx, c_toks in enumerate(self._chunk_tokens):
            if not q_tokens or q_weight_total == 0.0:
                lex_scores.append(0.0)
                continue
            matched = q_tokens & c_toks
            weighted_overlap = sum(self._idf.get(tok, 1.0) for tok in matched)
            title_low = self._chunks[idx].title.lower()
            title_bonus = sum(0.5 * self._idf.get(tok, 1.0) for tok in q_tokens if tok in title_low)
            lex_scores.append((weighted_overlap + title_bonus) / (1.5 * q_weight_total))

        norm_lex = lex_scores

        sem_scores = [0.0] * len(self._chunks)
        has_vectors = False
        if mode != "lexical" and self._client is not None:
            self._ensure_embeddings()
            if self._vectors is not None and len(self._vectors) == len(self._chunks):
                q_vec = self._query_cache.get(query)
                if q_vec is None:
                    t_emb = _time.perf_counter()
                    try:
                        q_resp = self._client.models.embed_content(
                            model=self._embedding_model,
                            contents=query,
                        )
                        q_vec = list(q_resp.embeddings[0].values)
                        if len(self._query_cache) >= 512:
                            self._query_cache.clear()
                        self._query_cache[query] = q_vec
                    except Exception as exc:
                        logger.warning("Gemini query embedding failed: %s", exc)
                        q_vec = None
                    self.last_embed_ms = round((_time.perf_counter() - t_emb) * 1000, 1)
                if q_vec is not None:
                    sem_scores = [_cosine(q_vec, v) for v in self._vectors]
                    has_vectors = True

        if mode == "vector":
            combined = [(sem if has_vectors else 0.0, idx) for idx, sem in enumerate(sem_scores)]
        elif mode == "lexical":
            combined = [(lex, idx) for idx, lex in enumerate(norm_lex)]
        else:
            combined = [
                (semantic_weight * sem + lexical_weight * lex if has_vectors else lex, idx)
                for idx, (sem, lex) in enumerate(zip(sem_scores, norm_lex))
            ]

        combined.sort(key=lambda pair: pair[0], reverse=True)
        self.last_retrieve_ms = round((_time.perf_counter() - t_start) * 1000, 1)
        return [
            (self._chunks[idx], score)
            for score, idx in combined[:top_k]
            if score > 0 or (mode != "lexical" and has_vectors)
        ]

    def retrieve(self, query: str, top_k: int = 6) -> list[GuideChunk]:
        return [chunk for chunk, _ in self.retrieve_with_scores(query, top_k=top_k)]
