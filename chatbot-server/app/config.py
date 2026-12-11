"""All settings in one place.

Each value is read from an environment variable (or the .env file), with a
default. To reuse this chatbot on another site, you only change these.
"""
import os
from dataclasses import dataclass, field
from pathlib import Path


def _load_dotenv(path: Path) -> None:
    """Tiny .env reader so no extra package is needed. Real env vars win."""
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip())


_load_dotenv(Path(__file__).resolve().parent.parent / ".env")


def _int(name: str, default: int) -> int:
    return int(os.environ.get(name, default))


def _float(name: str, default: float) -> float:
    return float(os.environ.get(name, default))


@dataclass(frozen=True)
class Settings:
    # --- The website ---------------------------------------------------------
    site_url: str = os.environ.get("SITE_URL", "https://jamesquantai.com/")
    site_owner: str = os.environ.get("SITE_OWNER", "James Kwok")
    allowed_origins: list[str] = field(
        default_factory=lambda: [
            o.strip()
            for o in os.environ.get(
                "ALLOWED_ORIGINS",
                "https://jamesquantai.com,https://www.jamesquantai.com,http://localhost:8080",
            ).split(",")
            if o.strip()
        ]
    )
    max_pages: int = _int("MAX_PAGES", 60)

    # --- Ollama (the local AI) -----------------------------------------------
    ollama_url: str = os.environ.get("OLLAMA_URL", "http://localhost:11434")
    chat_model: str = os.environ.get("CHAT_MODEL", "llama3.2:3b")
    embed_model: str = os.environ.get("EMBED_MODEL", "nomic-embed-text")
    max_answer_tokens: int = _int("MAX_ANSWER_TOKENS", 300)
    context_window: int = _int("CONTEXT_WINDOW", 4096)

    # --- Retrieval -----------------------------------------------------------
    data_dir: str = os.environ.get("DATA_DIR", str(Path(__file__).resolve().parent.parent / "data"))
    top_k: int = _int("TOP_K", 5)
    # Cosine similarity (0 = unrelated, 1 = same meaning). Chunks below this
    # are ignored; if none are left the question is treated as off-topic.
    min_score: float = _float("MIN_SCORE", 0.5)
    chunk_chars: int = _int("CHUNK_CHARS", 900)

    # --- Abuse limits --------------------------------------------------------
    max_question_chars: int = _int("MAX_QUESTION_CHARS", 300)
    max_history_messages: int = _int("MAX_HISTORY_MESSAGES", 4)
    per_ip_daily_limit: int = _int("PER_IP_DAILY_LIMIT", 20)
    burst_per_minute: int = _int("BURST_PER_MINUTE", 5)
    global_daily_limit: int = _int("GLOBAL_DAILY_LIMIT", 1000)
    # A small CPU server can only run one or two answers at once.
    max_concurrent_answers: int = _int("MAX_CONCURRENT_ANSWERS", 1)
    max_queue_wait_seconds: int = _int("MAX_QUEUE_WAIT_SECONDS", 30)
    client_ip_header: str = os.environ.get("CLIENT_IP_HEADER", "CF-Connecting-IP")

    # --- Admin and schedule --------------------------------------------------
    admin_token: str = os.environ.get("ADMIN_TOKEN", "")
    reindex_every_hours: float = _float("REINDEX_EVERY_HOURS", 24)
    chat_enabled: bool = os.environ.get("CHAT_ENABLED", "true").lower() == "true"


settings = Settings()
