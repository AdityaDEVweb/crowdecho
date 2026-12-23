"""
CrowdEcho SQLite Storage Layer
------------------------------
Stores aggregate session metrics, settings, uploaded video metadata,
and processed replay timelines. No faces, biometrics, or individual
identities are ever stored.
"""

from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from analytics import DEFAULT_SETTINGS

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "crowdecho.db"


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class CrowdEchoStore:
    def __init__(self, db_path: Path = DB_PATH) -> None:
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=10)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS uploads (
                    upload_id TEXT PRIMARY KEY,
                    filename TEXT NOT NULL,
                    stored_path TEXT NOT NULL,
                    file_size INTEGER NOT NULL,
                    duration_sec REAL,
                    fps REAL,
                    width INTEGER,
                    height INTEGER,
                    source_type TEXT NOT NULL,
                    processing_status TEXT NOT NULL,
                    detection_backend TEXT,
                    frame_count INTEGER DEFAULT 0,
                    summary_json TEXT,
                    created_at TEXT NOT NULL,
                    deleted_at TEXT
                );

                CREATE TABLE IF NOT EXISTS replay_frames (
                    upload_id TEXT NOT NULL,
                    frame_index INTEGER NOT NULL,
                    timestamp_sec REAL NOT NULL,
                    payload_json TEXT NOT NULL,
                    PRIMARY KEY (upload_id, frame_index)
                );

                CREATE TABLE IF NOT EXISTS event_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    event_type TEXT NOT NULL,
                    zone_id TEXT,
                    message TEXT NOT NULL,
                    data_source TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                """
            )
            conn.commit()

    def get_settings(self) -> Dict[str, Any]:
        merged = dict(DEFAULT_SETTINGS)
        with self._lock, self._connect() as conn:
            rows = conn.execute("SELECT key, value FROM settings").fetchall()
            for r in rows:
                try:
                    merged[r["key"]] = json.loads(r["value"])
                except json.JSONDecodeError:
                    merged[r["key"]] = r["value"]
        return merged

    def update_settings(self, updates: Dict[str, Any]) -> Dict[str, Any]:
        now = _utc_now()
        allowed = set(DEFAULT_SETTINGS.keys())
        with self._lock, self._connect() as conn:
            for k, v in updates.items():
                if k in allowed:
                    conn.execute(
                        """
                        INSERT INTO settings (key, value, updated_at)
                        VALUES (?, ?, ?)
                        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
                        """,
                        (k, json.dumps(v), now),
                    )
            conn.commit()
        return self.get_settings()

    def log_event(
        self,
        event_type: str,
        message: str,
        data_source: str = "simulated",
        zone_id: Optional[str] = None,
    ) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO event_logs (event_type, zone_id, message, data_source, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (event_type, zone_id, message, data_source, _utc_now()),
            )
            # Keep log compact
            conn.execute(
                """
                DELETE FROM event_logs WHERE id NOT IN (
                    SELECT id FROM event_logs ORDER BY id DESC LIMIT 200
                )
                """
            )
            conn.commit()

    def get_recent_events(self, limit: int = 30) -> List[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT id, event_type, zone_id, message, data_source, created_at "
                "FROM event_logs ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]

    def save_upload(self, record: Dict[str, Any]) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO uploads (
                    upload_id, filename, stored_path, file_size, duration_sec, fps,
                    width, height, source_type, processing_status, detection_backend,
                    frame_count, summary_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(upload_id) DO UPDATE SET
                    duration_sec = excluded.duration_sec,
                    fps = excluded.fps,
                    width = excluded.width,
                    height = excluded.height,
                    processing_status = excluded.processing_status,
                    detection_backend = excluded.detection_backend,
                    frame_count = excluded.frame_count,
                    summary_json = excluded.summary_json
                """,
                (
                    record["upload_id"],
                    record["filename"],
                    record["stored_path"],
                    record["file_size"],
                    record.get("duration_sec"),
                    record.get("fps"),
                    record.get("width"),
                    record.get("height"),
                    record.get("source_type", "uploaded_mp4"),
                    record.get("processing_status", "uploaded"),
                    record.get("detection_backend"),
                    record.get("frame_count", 0),
                    json.dumps(record.get("summary")) if record.get("summary") is not None else None,
                    record.get("created_at", _utc_now()),
                ),
            )
            conn.commit()

    def get_upload(self, upload_id: str) -> Optional[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM uploads WHERE upload_id = ? AND deleted_at IS NULL",
                (upload_id,),
            ).fetchone()
            if not row:
                return None
            d = dict(row)
            d["summary"] = json.loads(d["summary_json"]) if d.get("summary_json") else None
            d.pop("summary_json", None)
            return d

    def list_uploads(self) -> List[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM uploads WHERE deleted_at IS NULL ORDER BY created_at DESC"
            ).fetchall()
            out = []
            for row in rows:
                d = dict(row)
                d["summary"] = json.loads(d["summary_json"]) if d.get("summary_json") else None
                d.pop("summary_json", None)
                d.pop("stored_path", None)
                out.append(d)
            return out

    def mark_upload_deleted(self, upload_id: str) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                "UPDATE uploads SET deleted_at = ?, processing_status = 'deleted' WHERE upload_id = ?",
                (_utc_now(), upload_id),
            )
            conn.execute("DELETE FROM replay_frames WHERE upload_id = ?", (upload_id,))
            conn.commit()

    def save_replay_frames(self, upload_id: str, frames: List[Dict[str, Any]]) -> None:
        with self._lock, self._connect() as conn:
            conn.execute("DELETE FROM replay_frames WHERE upload_id = ?", (upload_id,))
            conn.executemany(
                """
                INSERT INTO replay_frames (upload_id, frame_index, timestamp_sec, payload_json)
                VALUES (?, ?, ?, ?)
                """,
                [
                    (
                        upload_id,
                        int(f["frame_index"]),
                        float(f["timestamp_sec"]),
                        json.dumps(f),
                    )
                    for f in frames
                ],
            )
            conn.commit()

    def get_replay_frames(self, upload_id: str) -> List[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT payload_json FROM replay_frames WHERE upload_id = ? ORDER BY frame_index ASC",
                (upload_id,),
            ).fetchall()
            return [json.loads(r["payload_json"]) for r in rows]
