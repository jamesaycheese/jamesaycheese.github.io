"""Abuse limits, so nobody can hog your server.

The model is free to run, but your server's CPU is not unlimited: one person
asking non-stop would make everyone else wait. These limits keep it fair:

  - burst:   at most N questions per minute per visitor
  - daily:   at most N questions per day per visitor
  - global:  at most N questions per day in total
  - queue:   only a few answers are generated at the same time (see main.py)

Counts are kept in a small SQLite file so they survive a restart.
Visitor IPs are stored only as a hash.
"""
import hashlib
import sqlite3
import threading
import time
from pathlib import Path

from .config import settings


class Guard:
    def __init__(self, db_path: str):
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._db = sqlite3.connect(db_path, check_same_thread=False)
        self._db.execute("CREATE TABLE IF NOT EXISTS hits (ip TEXT, day TEXT, ts REAL)")
        self._db.execute("CREATE INDEX IF NOT EXISTS hits_day ON hits(day, ip)")
        self._lock = threading.Lock()

    def check_and_count(self, ip: str) -> str | None:
        """Count one question. Returns None if allowed, else a message for the visitor."""
        ip_hash = hashlib.sha256(f"site-chatbot:{ip}".encode()).hexdigest()[:24]
        now = time.time()
        day = time.strftime("%Y-%m-%d", time.gmtime(now))
        with self._lock:
            cur = self._db.cursor()
            # Forget old days so the file stays tiny.
            cur.execute("DELETE FROM hits WHERE day < ?", (day,))

            (total,) = cur.execute("SELECT COUNT(*) FROM hits WHERE day = ?", (day,)).fetchone()
            if total >= settings.global_daily_limit:
                return "The chat has reached its limit for today. Please come back tomorrow."

            (mine,) = cur.execute("SELECT COUNT(*) FROM hits WHERE day = ? AND ip = ?", (day, ip_hash)).fetchone()
            if mine >= settings.per_ip_daily_limit:
                return "You have reached today’s question limit. Please come back tomorrow."

            (recent,) = cur.execute(
                "SELECT COUNT(*) FROM hits WHERE ip = ? AND ts > ?", (ip_hash, now - 60)
            ).fetchone()
            if recent >= settings.burst_per_minute:
                return "You are asking quickly. Please wait a minute and try again."

            cur.execute("INSERT INTO hits VALUES (?, ?, ?)", (ip_hash, day, now))
            self._db.commit()
            return None

    def usage(self) -> dict:
        day = time.strftime("%Y-%m-%d", time.gmtime())
        with self._lock:
            total, visitors = self._db.execute(
                "SELECT COUNT(*), COUNT(DISTINCT ip) FROM hits WHERE day = ?", (day,)
            ).fetchone()
        return {"date": day, "questions_today": total, "visitors_today": visitors}
