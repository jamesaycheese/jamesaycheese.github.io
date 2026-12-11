"""Talk to Ollama, the program that runs open-source models on this machine.

Two calls are used:
  embed()        text -> vectors      (POST /api/embed, model nomic-embed-text)
  chat_stream()  prompt -> answer      (POST /api/chat,  model llama3.2)

nomic-embed-text was trained with task prefixes: documents are embedded as
"search_document: ..." and questions as "search_query: ...". Using them
noticeably improves retrieval.
"""
import json
from collections.abc import AsyncIterator

import httpx

from .config import settings

# Keep models loaded in memory between questions so answers start fast.
KEEP_ALIVE = "24h"


def embed_documents(texts: list[str]) -> list[list[float]]:
    return _embed([f"search_document: {t}" for t in texts])


def embed_query(text: str) -> list[float]:
    return _embed([f"search_query: {text}"])[0]


def _embed(texts: list[str]) -> list[list[float]]:
    vectors: list[list[float]] = []
    with httpx.Client(timeout=120) as client:
        for i in range(0, len(texts), 32):  # small batches keep memory low
            res = client.post(
                f"{settings.ollama_url}/api/embed",
                json={"model": settings.embed_model, "input": texts[i : i + 32], "keep_alive": KEEP_ALIVE},
            )
            res.raise_for_status()
            vectors.extend(res.json()["embeddings"])
    return vectors


async def chat_stream(messages: list[dict]) -> AsyncIterator[str]:
    """Yield the answer piece by piece as the model writes it."""
    payload = {
        "model": settings.chat_model,
        "messages": messages,
        "stream": True,
        "keep_alive": KEEP_ALIVE,
        "options": {
            "num_predict": settings.max_answer_tokens,  # hard cap on answer length
            "num_ctx": settings.context_window,
            "temperature": 0.2,  # low = stick to the facts given
        },
    }
    async with httpx.AsyncClient(timeout=httpx.Timeout(180, connect=5)) as client:
        async with client.stream("POST", f"{settings.ollama_url}/api/chat", json=payload) as res:
            res.raise_for_status()
            async for line in res.aiter_lines():  # Ollama streams one JSON object per line
                if not line:
                    continue
                part = json.loads(line)
                text = part.get("message", {}).get("content", "")
                if text:
                    yield text
                if part.get("done"):
                    break
