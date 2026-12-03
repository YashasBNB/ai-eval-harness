"""Lightweight local TF-IDF vector store for public-sector documents."""

import math
import re
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

TOKEN_RE = re.compile(r"[a-zA-Z0-9äöåÄÖÅ§]+")
STOPWORDS = {
    "the", "a", "an", "is", "are", "was", "were", "be", "been", "to", "of", "in", "for",
    "on", "with", "as", "by", "at", "from", "or", "and", "that", "this", "it", "its",
    "what", "which", "who", "when", "where", "why", "how", "does", "do", "did", "can",
    "any", "not", "no", "into", "about", "under", "such", "shall", "must", "may",
    "mikä", "mitä", "onko", "kuinka", "miten", "ja", "tai", "ei", "se", "kun",
    "vad", "är", "och", "eller", "ett", "en", "det", "att", "som", "för", "med", "om",
}


@dataclass
class Passage:
    doc_id: str
    section: str
    text: str
    tokens: Counter[str]
    norm: float


def _tokenize(text: str) -> Counter[str]:
    """Tokenize content words (plus single-digit article/section numbers) and 4/5-char prefixes."""
    words = [w.lower() for w in TOKEN_RE.findall(text) if w.lower() not in STOPWORDS and (len(w) >= 2 or w.isdigit())]
    counts: Counter[str] = Counter()
    for w in words:
        counts[w] += 1.5
        if len(w) >= 5:
            counts[w[:4]] += 0.35
            counts[w[:5]] += 0.35
    return counts


def _cosine(a: Counter[str], norm_a: float, b: Counter[str], norm_b: float, idf: dict[str, float]) -> float:
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    dot = sum((a[t] * idf.get(t, 1.0)) * (b[t] * idf.get(t, 1.0)) for t in a if t in b)
    return dot / (norm_a * norm_b)


def _chunk_markdown(doc_id: str, raw: str, max_words: int = 380, overlap_words: int = 50) -> list[tuple[str, str]]:
    """Split markdown into section-aware chunks (~500 tokens max)."""
    chunks: list[tuple[str, str]] = []
    current_section = doc_id
    buffer: list[str] = []

    def flush(sec: str, lines: list[str]) -> None:
        body_lines = [ln for ln in lines if ln.strip() and not ln.strip().startswith("#")]
        if not body_lines:
            return
        text = "\n".join(lines).strip()
        words = text.split()
        if len(words) <= max_words:
            chunks.append((sec, text))
            return
        step = max(1, max_words - overlap_words)
        for i in range(0, len(words), step):
            part = " ".join(words[i : i + max_words])
            if part:
                chunks.append((sec, part))

    for line in raw.splitlines():
        if line.startswith(("## ", "### ")):
            flush(current_section, buffer)
            current_section = line.lstrip("# ").strip()
            buffer = [line]
        else:
            buffer.append(line)
    flush(current_section, buffer)
    return chunks


class DocumentStore:
    """In-memory TF-IDF passage store."""

    def __init__(self, data_dir: Path) -> None:
        self.data_dir = data_dir
        self.passages: list[Passage] = []
        self.doc_counts: dict[str, int] = {}
        self.idf: dict[str, float] = {}
        self._load()

    def _load(self) -> None:
        raw_chunks: list[tuple[str, str, str, Counter[str]]] = []
        for path in sorted(self.data_dir.glob("*.md")):
            if path.name.upper() == "LICENCE.MD":
                continue
            doc_id = path.stem
            text = path.read_text(encoding="utf-8")
            chunks = _chunk_markdown(doc_id, text)
            self.doc_counts[doc_id] = len(chunks)
            for section, chunk_text in chunks:
                # Boost section heading terms (e.g. Article numbers, § numbers)
                raw_chunks.append((doc_id, section, chunk_text, _tokenize(f"{section} {section} {chunk_text}")))

        n_docs = max(1, len(raw_chunks))
        df: Counter[str] = Counter()
        for _, _, _, tok in raw_chunks:
            for t in tok:
                df[t] += 1
        self.idf = {t: math.log((n_docs + 1) / (freq + 1)) + 1.0 for t, freq in df.items()}

        for doc_id, section, chunk_text, tok in raw_chunks:
            norm = math.sqrt(sum((c * self.idf.get(t, 1.0)) ** 2 for t, c in tok.items()))
            self.passages.append(Passage(doc_id=doc_id, section=section, text=chunk_text, tokens=tok, norm=norm))

    def search(self, query: str, top_k: int = 4, doc_filter: str | None = None) -> list[tuple[Passage, float]]:
        q_tok = _tokenize(query)
        q_norm = math.sqrt(sum((c * self.idf.get(t, 1.0)) ** 2 for t, c in q_tok.items()))
        scored: list[tuple[Passage, float]] = []
        for p in self.passages:
            if doc_filter and doc_filter != "all" and p.doc_id != doc_filter:
                continue
            score = _cosine(q_tok, q_norm, p.tokens, p.norm, self.idf)
            scored.append((p, score))
        scored.sort(key=lambda x: x[1], reverse=True)
        return scored[:top_k]
