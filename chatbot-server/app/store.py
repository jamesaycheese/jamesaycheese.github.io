"""The vector database (Chroma) and the indexing pipeline.

    crawl site -> clean text -> chunks -> vectors (Ollama) -> Chroma

Chroma stores each chunk's vector, its text and where it came from, in files
under data/. A search returns the chunks whose vectors are closest to the
question's vector.

Re-indexing builds a NEW collection first and only then swaps it in, so the
chatbot keeps answering from the old index while the new one is built.
"""
import hashlib
import threading
import time

import chromadb

from . import ollama
from .chunk import chunk_text
from .config import settings
from .crawl import crawl

LIVE = "site-live"
BUILDING = "site-building"

_client = chromadb.PersistentClient(path=settings.data_dir)
_lock = threading.Lock()  # only one re-index at a time
last_index: dict = {}


def reindex() -> dict:
    """Rebuild the knowledge base from the live website."""
    if not _lock.acquire(blocking=False):
        return {"status": "already running"}
    try:
        started = time.time()
        pages = crawl(settings.site_url, settings.max_pages)

        ids, docs, metas = [], [], []
        for page in pages:
            page_id = hashlib.sha1(page.url.encode()).hexdigest()[:12]
            for i, chunk in enumerate(chunk_text(page.text, settings.chunk_chars)):
                ids.append(f"{page_id}-{i}")
                # The page title is part of the embedded text so each chunk
                # carries its context ("Name That LLM: Results ...").
                docs.append(f"{page.title}\n{chunk}")
                metas.append({"url": page.url, "title": page.title})

        if not docs:
            return {"status": "no content found", "site": settings.site_url}

        # One extra "site overview" chunk listing every page with its short
        # description. Questions like "What projects has James built?" need a
        # list across many pages, which no single page chunk contains.
        ids.append("site-overview")
        docs.append(site_overview(pages))
        metas.append({"url": settings.site_url, "title": "Site overview"})

        vectors = ollama.embed_documents(docs)

        _drop(BUILDING)
        new = _client.create_collection(BUILDING, configuration={"hnsw": {"space": "cosine"}}, embedding_function=None)
        for i in range(0, len(ids), 500):
            new.add(ids=ids[i : i + 500], embeddings=vectors[i : i + 500], documents=docs[i : i + 500], metadatas=metas[i : i + 500])

        # Swap: the new index becomes the live one.
        _drop(LIVE)
        new.modify(name=LIVE)

        last_index.update(
            status="ok",
            pages=len(pages),
            chunks=len(docs),
            seconds=round(time.time() - started, 1),
            finished_at=time.strftime("%Y-%m-%d %H:%M:%S UTC", time.gmtime()),
        )
        return dict(last_index)
    finally:
        _lock.release()


def site_overview(pages) -> str:
    lines = [f"Site overview: every page on {settings.site_owner}'s website, with what it is about."]
    for p in pages:
        about = p.description or p.text.split("\n")[0][:200]
        lines.append(f"- {p.title}: {about} ({p.url})")
    return "\n".join(lines)


def search(question_vector: list[float], top_k: int) -> list[dict]:
    """Closest chunks, each with a similarity score from 0 to 1."""
    try:
        col = _client.get_collection(LIVE, embedding_function=None)
    except Exception:
        return []  # not indexed yet
    if col.count() == 0:
        return []
    res = col.query(
        query_embeddings=[question_vector],
        n_results=min(top_k, col.count()),
        include=["documents", "metadatas", "distances"],
    )
    return [
        # Chroma returns cosine DISTANCE; similarity = 1 - distance.
        {"text": doc, "url": meta["url"], "title": meta["title"], "score": 1 - dist}
        for doc, meta, dist in zip(res["documents"][0], res["metadatas"][0], res["distances"][0])
    ]


def chunk_count() -> int:
    try:
        return _client.get_collection(LIVE, embedding_function=None).count()
    except Exception:
        return 0


def _drop(name: str) -> None:
    try:
        _client.delete_collection(name)
    except Exception:
        pass
