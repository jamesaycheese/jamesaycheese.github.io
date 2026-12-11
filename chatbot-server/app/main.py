"""The web server (FastAPI). Run with:  uvicorn app.main:app --port 8000

Endpoints
  POST /chat            {"message": "...", "history": [...]} -> streamed answer
  POST /admin/reindex   rebuild the knowledge base (header: Authorization: Bearer <ADMIN_TOKEN>)
  GET  /admin/usage     today's counts and index status (same header)
  GET  /health          is it up, and how many chunks are indexed

/chat streams "NDJSON": one small JSON object per line, so the website can
show the answer word by word while the model is still writing:
  {"type": "sources", "sources": [...]}
  {"type": "token", "text": "James "}
  {"type": "token", "text": "has ..."}
  {"type": "done"}
or {"type": "error", "message": "..."} at any point.
"""
import asyncio
import json
import threading
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel

from . import rag, store
from .config import settings
from .guard import Guard

guard = Guard(str(Path(settings.data_dir) / "usage.sqlite3"))
# Only this many answers are generated at the same time; others wait in line.
answer_slots = asyncio.Semaphore(settings.max_concurrent_answers)


def start_reindex_in_background() -> bool:
    """Re-indexing takes a while on a CPU, so it never blocks a request."""
    if store._lock.locked():
        return False
    threading.Thread(target=_safe_reindex, daemon=True).start()
    return True


def _safe_reindex() -> None:
    try:
        print("re-index:", store.reindex())
    except Exception as err:  # keep the server up even if the site or Ollama is down
        print("re-index failed:", err)
        store.last_index.update(status=f"failed: {err}")


async def reindex_schedule() -> None:
    """Re-index on start-up if empty, then every REINDEX_EVERY_HOURS (backup for the GitHub Action)."""
    if store.chunk_count() == 0:
        start_reindex_in_background()
    while settings.reindex_every_hours > 0:
        await asyncio.sleep(settings.reindex_every_hours * 3600)
        start_reindex_in_background()


@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(reindex_schedule())
    yield
    task.cancel()


app = FastAPI(title="Site chatbot", lifespan=lifespan)

# CORS: browsers only let pages from these sites call /chat.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_methods=["POST", "GET"],
    allow_headers=["Content-Type"],
    max_age=86400,
)


class Turn(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    message: str
    history: list[Turn] = []


@app.get("/health")
def health():
    return {"ok": True, "chunks": store.chunk_count()}


@app.post("/chat")
async def chat(body: ChatRequest, request: Request):
    # 1. Basic checks ----------------------------------------------------------
    if not settings.chat_enabled:
        return _error(503, "The chat is switched off right now.")
    origin = request.headers.get("origin")
    if origin not in settings.allowed_origins:
        return _error(403, "Origin not allowed.")
    question = body.message.strip()
    if not question:
        return _error(400, "Please type a question.")
    if len(question) > settings.max_question_chars:
        return _error(400, f"Please keep questions under {settings.max_question_chars} characters.")
    history = _clean_history(body.history)

    # 2. Abuse limits ----------------------------------------------------------
    blocked = guard.check_and_count(_client_ip(request))
    if blocked:
        return _error(429, blocked)

    # 3. Retrieve (embedding call runs in a thread so the server stays responsive)
    try:
        chunks = await asyncio.to_thread(rag.retrieve, question, history)
    except Exception as err:
        print("retrieve failed:", err)
        return _error(503, "The assistant is not available right now. Please try again later.")

    # 4. Stream the answer ------------------------------------------------------
    async def stream():
        if not chunks:
            yield _line(type="token", text=rag.off_topic_reply())
            yield _line(type="done")
            return
        try:
            await asyncio.wait_for(answer_slots.acquire(), timeout=settings.max_queue_wait_seconds)
        except TimeoutError:
            yield _line(type="error", message="The assistant is busy. Please try again in a minute.")
            return
        try:
            yield _line(type="sources", sources=rag.sources(chunks))
            async for piece in rag.generate(question, history, chunks):
                yield _line(type="token", text=piece)
            yield _line(type="done")
        except Exception as err:
            print("generate failed:", err)
            yield _line(type="error", message="Something went wrong. Please try again.")
        finally:
            answer_slots.release()

    return StreamingResponse(stream(), media_type="application/x-ndjson")


@app.post("/admin/reindex")
def admin_reindex(authorization: str = Header(default="")):
    _require_admin(authorization)
    started = start_reindex_in_background()
    return JSONResponse({"started": started, "note": "Runs in the background; see /admin/usage."}, status_code=202)


@app.get("/admin/usage")
def admin_usage(authorization: str = Header(default="")):
    _require_admin(authorization)
    return {**guard.usage(), "chunks": store.chunk_count(), "last_index": store.last_index}


# --- helpers ---------------------------------------------------------------


def _clean_history(history: list[Turn]) -> list[dict]:
    """Keep only the last few real turns, trimmed, so prompts stay small."""
    turns = [
        {"role": t.role, "content": t.content.strip()[: settings.max_question_chars * 3]}
        for t in history
        if t.role in ("user", "assistant") and t.content.strip()
    ][-settings.max_history_messages :]
    while turns and turns[0]["role"] != "user":
        turns.pop(0)
    return turns


def _client_ip(request: Request) -> str:
    header = settings.client_ip_header
    if header and request.headers.get(header):
        return request.headers[header].split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _require_admin(authorization: str) -> None:
    if not settings.admin_token or authorization != f"Bearer {settings.admin_token}":
        raise HTTPException(status_code=401, detail="Unauthorized")


def _line(**data) -> str:
    return json.dumps(data) + "\n"


def _error(status: int, message: str) -> JSONResponse:
    return JSONResponse({"error": message}, status_code=status)
