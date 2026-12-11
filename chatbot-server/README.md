# Site chatbot: RAG with self-hosted open-source models

A chatbot for a website that answers **only from that website's content**,
running entirely on your own machine with open-source models. No paid API,
no data sent to an AI company.

Step-by-step setup in Cantonese: [SETUP.zh-HK.md](SETUP.zh-HK.md).

## Architecture

```
                         ┌──────────────────── your server ─────────────────────┐
 visitor's browser       │                                                      │
 ┌──────────────┐  HTTPS │  FastAPI (app/main.py)                               │
 │ chat widget  │ ─────► │   1. checks: origin, length, per-visitor limits      │
 │ js/chatbot.js│        │   2. embed question ──► Ollama: nomic-embed-text     │
 │              │ ◄───── │   3. top-5 chunks   ──► Chroma vector DB (data/)     │
 └──────────────┘ stream │   4. off-topic? refuse (no LLM call)                 │
                         │   5. answer         ──► Ollama: llama3.2 (streamed)  │
                         └──────────────────────────────────────────────────────┘

 Indexing (on every site push via GitHub Action, plus daily):
   crawl site ─► clean text ─► chunks (~900 chars) ─► embeddings ─► Chroma
```

| Piece | Tool | Why |
|---|---|---|
| LLM | Llama 3.2 (3B on a Mac, 1B on a small CPU server) via **Ollama** | Open-source, runs offline, one command to install models |
| Embeddings | **nomic-embed-text** via Ollama | Small (270 MB), strong retrieval quality, same runtime as the LLM |
| Vector store | **Chroma** (embedded, files on disk) | No separate database server to run |
| API | **FastAPI** + streaming NDJSON | Answer appears word by word |
| Front end | `js/chatbot.js` | One file, no build step, reusable on any site |

## What each file does

| File | Role |
|---|---|
| `app/main.py` | HTTP endpoints, input checks, streaming, schedules daily re-index |
| `app/rag.py` | Retrieve, off-topic check, prompt, generate |
| `app/store.py` | Build the Chroma index (and swap it in safely), search it |
| `app/crawl.py` | Crawl same-site links, turn HTML into clean text with headings |
| `app/chunk.py` | Split text into overlapping, heading-prefixed chunks |
| `app/ollama.py` | Calls to Ollama's `/api/embed` and `/api/chat` |
| `app/guard.py` | Per-visitor and global limits (SQLite) |
| `app/config.py` | Every setting, from `.env` |
| `tests/` | Unit tests plus an end-to-end test with a fake Ollama |
| `deploy/` | systemd service and Caddy (HTTPS) config for a Linux server |

## Guardrails

- **Only site content:** the model sees nothing but the retrieved chunks, and
  the system prompt tells it to refuse anything else.
- **Off-topic filter:** if no chunk scores above `MIN_SCORE`, the server replies
  with a fixed refusal and never runs the LLM. Tune it with the
  `retrieval top_score=` lines in the log.
- **Prompt injection:** site text and history are wrapped and marked as
  reference material, not instructions.
- **Abuse limits:** 20 questions per visitor per day, 5 per minute, 1,000 per
  day overall, 300-character questions, ~300-token answers, last 4 messages of
  history, and only `MAX_CONCURRENT_ANSWERS` generated at once.
- **CORS:** only your website's pages can call `/chat` from a browser.

## Keeping it up to date

`.github/workflows/chatbot-reindex.yml` calls `POST /admin/reindex` after
every push to `main`, so new projects, books and apps are picked up within a
few minutes. The server also re-indexes every 24 hours as a backup. New pages
must be linked from somewhere on the site so the crawler finds them.

## Run locally

```bash
ollama pull llama3.2:3b && ollama pull nomic-embed-text
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # set ADMIN_TOKEN
uvicorn app.main:app --port 8000
```

Tests (no Ollama needed): `pip install -r requirements-dev.txt && pytest -q`

## Reuse on another site (e.g. getretireclear.com)

Copy `chatbot-server/` and `js/chatbot.js`, then change `SITE_URL`,
`SITE_OWNER` and `ALLOWED_ORIGINS` in `.env`. For a product site, edit the
system prompt in `app/rag.py` so it speaks as the product instead of about a
person.
