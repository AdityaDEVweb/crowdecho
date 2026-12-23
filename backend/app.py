"""
CrowdEcho Flask REST API
------------------------
Endpoints required by the CrowdEcho specification:
  GET  /api/health
  GET  /api/dashboard
  GET  /api/zones
  POST /api/upload
  POST /api/process
  GET  /api/analytics
  GET  /api/session

Additional supporting endpoints:
  POST /api/simulation/tick
  POST /api/simulation/reset
  POST /api/simulation/scenario
  GET  /api/uploads
  GET  /api/video/<upload_id>
  GET  /api/video/<upload_id>/replay
  DELETE /api/uploads/<upload_id>
  GET/PUT /api/settings
  GET  /api/reports
"""

from __future__ import annotations

import csv
import io
import logging
import mimetypes
import os
import re
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Optional

from flask import Flask, Response, jsonify, request, send_file
from flask_cors import CORS
from werkzeug.utils import secure_filename

from analytics import (
    DEFAULT_SETTINGS,
    ZONE_DEFINITIONS,
    analyze_zone_series,
    compute_dashboard_summary,
)
from detector import (
    _simulate_replay_frames,
    generate_demo_clip_mp4,
    get_cv_capabilities,
    process_video_file,
)
from simulator import FestSimulator
from storage import CrowdEchoStore

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("crowdecho.api")

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"
SAMPLE_DIR = BASE_DIR / "sample_data"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
SAMPLE_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_EXTENSIONS = {"mp4", "mov", "avi", "webm", "mkv"}
MAX_CONTENT_LENGTH = 150 * 1024 * 1024  # 150 MB safety limit for sample videos

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_CONTENT_LENGTH
CORS(app, resources={r"/api/*": {"origins": "*"}})

store = CrowdEchoStore()
simulator = FestSimulator(initial_tick=13)  # Start with Food Court actively flagged for instant wow factor

state_lock = threading.Lock()
runtime_state: Dict[str, Any] = {
    "mode": "demo",  # "demo" | "video"
    "data_source": "simulated",  # "simulated" | "real_detection"
    "active_upload_id": None,
    "active_video_name": None,
    "active_video_histories": None,
    "active_detection_backend": None,
    "active_notice": "Running simulated college fest scenario — no real video uploaded.",
    "processing": {
        "status": "idle",  # idle | processing | complete | fallback | error
        "progress": 0,
        "message": "Ready (Demo Mode active)",
        "updated_at": datetime.now(timezone.utc).isoformat(),
    },
    "last_flagged_zones": set(),
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _allowed_file(filename: str) -> bool:
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def _get_current_histories() -> Dict[str, Any]:
    with state_lock:
        if runtime_state["mode"] == "video" and runtime_state["active_video_histories"]:
            return {
                "histories": runtime_state["active_video_histories"],
                "data_source": runtime_state["data_source"],
                "session_id": f"video-{runtime_state['active_upload_id']}",
                "dots": None,
            }
    snap = simulator.get_snapshot()
    return {
        "histories": snap["history"],
        "data_source": "simulated",
        "session_id": snap["session_id"],
        "tick": snap["tick"],
        "dots": snap["dots"],
    }


def _build_dashboard_payload() -> Dict[str, Any]:
    settings = store.get_settings()
    current = _get_current_histories()
    histories = current["histories"]

    zones = []
    for z_meta in ZONE_DEFINITIONS:
        z_hist = histories.get(z_meta["id"], [])
        analyzed = analyze_zone_series(z_meta, z_hist, settings)
        if current["dots"] is not None:
            analyzed["dots"] = current["dots"].get(z_meta["id"], [])
        else:
            analyzed["dots"] = []
        zones.append(analyzed)

    stats, time_series, alerts = compute_dashboard_summary(zones, histories, settings)

    # Record newly flagged zone transitions into the audit log
    currently_flagged = {z["id"] for z in zones if z["flagged"]}
    with state_lock:
        prev_flagged = set(runtime_state["last_flagged_zones"])
        newly_flagged = currently_flagged - prev_flagged
        cleared = prev_flagged - currently_flagged
        runtime_state["last_flagged_zones"] = currently_flagged
        mode = runtime_state["mode"]
        notice = runtime_state["active_notice"]
        backend = runtime_state["active_detection_backend"]
        processing = dict(runtime_state["processing"])
        active_upload_id = runtime_state["active_upload_id"]
        active_video_name = runtime_state["active_video_name"]

    for zid in newly_flagged:
        z_obj = next((z for z in zones if z["id"] == zid), None)
        if z_obj:
            store.log_event(
                "congestion_review",
                f"{z_obj['name']}: Potential Congestion – Review This Zone "
                f"({z_obj['estimated_count']} est., {z_obj['incoming']} in/min, "
                f"{z_obj['consecutive_both_rising']} consecutive rising windows).",
                data_source=current["data_source"],
                zone_id=zid,
            )
    for zid in cleared:
        z_obj = next((z for z in zones if z["id"] == zid), None)
        if z_obj:
            store.log_event(
                "zone_cleared",
                f"{z_obj['name']} exited review state (now {z_obj['status_label']}).",
                data_source=current["data_source"],
                zone_id=zid,
            )

    return {
        "session": {
            "session_id": current["session_id"],
            "mode": mode,
            "data_source": current["data_source"],
            "is_simulated": current["data_source"] != "real_detection",
            "tick": current.get("tick", len(time_series) - 1),
            "active_upload_id": active_upload_id,
            "active_video_name": active_video_name,
            "detection_backend": backend,
            "notice": notice,
            "processing": processing,
            "generated_at": _now_iso(),
        },
        "stats": stats,
        "zones": zones,
        "time_series": time_series,
        "alerts": alerts,
        "settings": settings,
        "capabilities": get_cv_capabilities(),
        "privacy": {
            "face_recognition": False,
            "identity_tracking": False,
            "aggregate_only": True,
            "automated_emergency_decisions": False,
            "disclaimer": (
                "Educational prototype only. Not a certified crowd safety or "
                "emergency prediction system. Estimates and simulated data are labeled."
            ),
        },
    }


def _stream_file_with_range(file_path: Path, mimetype: str = "video/mp4") -> Response:
    """Support HTTP Range requests so browser <video> scrubbing works cleanly."""
    file_size = file_path.stat().st_size
    range_header = request.headers.get("Range", None)
    if not range_header:
        return send_file(file_path, mimetype=mimetype)

    m = re.match(r"bytes=(\d+)-(\d*)", range_header)
    if not m:
        return send_file(file_path, mimetype=mimetype)

    start = int(m.group(1))
    end = int(m.group(2)) if m.group(2) else file_size - 1
    end = min(end, file_size - 1)
    if start >= file_size or start > end:
        return Response(status=416)

    length = end - start + 1
    with open(file_path, "rb") as f:
        f.seek(start)
        data = f.read(length)

    resp = Response(data, 206, mimetype=mimetype, direct_passthrough=True)
    resp.headers["Content-Range"] = f"bytes {start}-{end}/{file_size}"
    resp.headers["Accept-Ranges"] = "bytes"
    resp.headers["Content-Length"] = str(length)
    return resp


def _ensure_builtin_demo_replay() -> None:
    """Ensure a built-in simulated replay clip exists for immediate demonstration."""
    demo_id = "demo-fest-clip"
    if store.get_upload(demo_id) and store.get_replay_frames(demo_id):
        return

    sample_mp4 = SAMPLE_DIR / "sample_fest_demo.mp4"
    has_mp4 = sample_mp4.exists() or generate_demo_clip_mp4(sample_mp4, duration_sec=16, fps=10)
    replay_data = _simulate_replay_frames(
        duration_sec=16.0,
        fps_sample=1.0,
        reason="Built-in synthetic college fest replay clip (SIMULATED DATA — no real individuals).",
    )
    store.save_upload(
        {
            "upload_id": demo_id,
            "filename": "sample_fest_demo.mp4",
            "stored_path": str(sample_mp4) if has_mp4 else "",
            "file_size": sample_mp4.stat().st_size if has_mp4 else 0,
            "duration_sec": replay_data["duration_sec"],
            "fps": replay_data["fps"],
            "width": replay_data["width"],
            "height": replay_data["height"],
            "source_type": "builtin_demo",
            "processing_status": "simulated_ready",
            "detection_backend": "simulated_fallback",
            "frame_count": len(replay_data["frames"]),
            "summary": {
                "notice": replay_data["notice"],
                "data_source": "simulated",
                "peak_total": max(f["total_people"] for f in replay_data["frames"]),
                "peak_food_court": max(f["zone_counts"]["food-court"] for f in replay_data["frames"]),
            },
        }
    )
    store.save_replay_frames(demo_id, replay_data["frames"])


# ---------------------------------------------------------------------------
# Error Handlers
# ---------------------------------------------------------------------------

@app.errorhandler(413)
def handle_file_too_large(_err):
    return jsonify({"error": "Uploaded video exceeds the 150 MB sample limit."}), 413


@app.errorhandler(404)
def handle_not_found(_err):
    return jsonify({"error": "API endpoint or resource not found."}), 404


@app.errorhandler(500)
def handle_server_error(err):
    logger.exception("Unhandled server error: %s", err)
    return jsonify({"error": "Internal server error. Check backend logs."}), 500


# ---------------------------------------------------------------------------
# Core Required Endpoints
# ---------------------------------------------------------------------------

@app.route("/api/health", methods=["GET"])
def api_health():
    caps = get_cv_capabilities()
    with state_lock:
        mode = runtime_state["mode"]
        proc_status = runtime_state["processing"]["status"]
    return jsonify(
        {
            "status": "ok",
            "service": "CrowdEcho API",
            "version": "1.0.0",
            "timestamp": _now_iso(),
            "mode": mode,
            "processing_status": proc_status,
            "capabilities": caps,
            "privacy_guarantee": "No face recognition, no identity tracking, aggregate-only analytics.",
        }
    )


@app.route("/api/dashboard", methods=["GET"])
def api_dashboard():
    return jsonify(_build_dashboard_payload())


@app.route("/api/zones", methods=["GET"])
def api_zones():
    payload = _build_dashboard_payload()
    return jsonify(
        {
            "zones": payload["zones"],
            "flows": payload["stats"]["flows"],
            "data_source": payload["session"]["data_source"],
            "is_simulated": payload["session"]["is_simulated"],
            "generated_at": payload["session"]["generated_at"],
        }
    )


@app.route("/api/analytics", methods=["GET"])
def api_analytics():
    zone_filter = request.args.get("zone", "").strip()
    limit_raw = request.args.get("window", "").strip()
    payload = _build_dashboard_payload()
    series = payload["time_series"]

    if limit_raw.isdigit():
        limit = max(4, min(120, int(limit_raw)))
        series = series[-limit:]

    zones = payload["zones"]
    if zone_filter:
        zones = [z for z in zones if z["id"] == zone_filter]
        if not zones:
            return jsonify({"error": f"Unknown zone id: {zone_filter}"}), 404

    return jsonify(
        {
            "data_source": payload["session"]["data_source"],
            "is_simulated": payload["session"]["is_simulated"],
            "time_series": series,
            "zones": zones,
            "alerts": payload["alerts"],
            "events": store.get_recent_events(limit=25),
            "settings": payload["settings"],
        }
    )


@app.route("/api/session", methods=["GET"])
def api_session():
    payload = _build_dashboard_payload()
    return jsonify(
        {
            "session": payload["session"],
            "capabilities": payload["capabilities"],
            "privacy": payload["privacy"],
            "uploads": store.list_uploads(),
        }
    )


@app.route("/api/upload", methods=["POST"])
def api_upload():
    if "video" not in request.files and "file" not in request.files:
        return jsonify({"error": "No video file provided. Send multipart form field 'video'."}), 400

    file = request.files.get("video") or request.files.get("file")
    if file is None or not file.filename:
        return jsonify({"error": "Empty filename."}), 400

    if not _allowed_file(file.filename):
        return (
            jsonify(
                {
                    "error": (
                        f"Unsupported file format. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}"
                    )
                }
            ),
            400,
        )

    safe_name = secure_filename(file.filename)
    upload_id = uuid.uuid4().hex[:12]
    ext = safe_name.rsplit(".", 1)[1].lower()
    stored_path = UPLOAD_DIR / f"{upload_id}.{ext}"
    file.save(str(stored_path))
    file_size = stored_path.stat().st_size

    if file_size == 0:
        stored_path.unlink(missing_ok=True)
        return jsonify({"error": "Uploaded file is empty."}), 400

    record = {
        "upload_id": upload_id,
        "filename": safe_name,
        "stored_path": str(stored_path),
        "file_size": file_size,
        "source_type": "uploaded_mp4",
        "processing_status": "uploaded",
        "detection_backend": None,
        "frame_count": 0,
        "created_at": _now_iso(),
    }
    store.save_upload(record)
    store.log_event(
        "video_uploaded",
        f"Sample footage uploaded: {safe_name} ({round(file_size / (1024 * 1024), 2)} MB). Ready to process.",
        data_source="user_upload",
    )

    return jsonify(
        {
            "upload_id": upload_id,
            "filename": safe_name,
            "file_size": file_size,
            "video_url": f"/api/video/{upload_id}",
            "status": "uploaded",
            "capabilities": get_cv_capabilities(),
        }
    ), 201


@app.route("/api/process", methods=["POST"])
def api_process():
    body = request.get_json(silent=True) or {}
    upload_id = str(body.get("upload_id", "")).strip()
    sample_every_sec = float(body.get("sample_every_sec", 1.0))
    sample_every_sec = max(0.25, min(5.0, sample_every_sec))
    force_simulated = bool(body.get("force_simulated", False))

    if not upload_id:
        # Allow instant processing of the built-in demo clip when none supplied
        _ensure_builtin_demo_replay()
        upload_id = "demo-fest-clip"

    record = store.get_upload(upload_id)
    if not record:
        return jsonify({"error": f"Upload '{upload_id}' not found."}), 404

    with state_lock:
        runtime_state["processing"] = {
            "status": "processing",
            "progress": 10,
            "message": f"Processing {record['filename']} (aggregate person detection only)...",
            "updated_at": _now_iso(),
        }

    settings = store.get_settings()

    def _on_progress(curr: int, total: int) -> None:
        pct = min(95, max(10, int((curr / max(1, total)) * 90)))
        with state_lock:
            runtime_state["processing"]["progress"] = pct
            runtime_state["processing"]["updated_at"] = _now_iso()

    try:
        video_path = Path(record["stored_path"]) if record.get("stored_path") else Path("__missing__")
        result = process_video_file(
            video_path=video_path,
            settings=settings,
            sample_every_sec=sample_every_sec,
            progress_cb=_on_progress,
            force_simulated=force_simulated or record.get("source_type") == "builtin_demo",
        )

        frames = result["frames"]
        peak_total = max((f["total_people"] for f in frames), default=0)
        peak_food = max((f["zone_counts"].get("food-court", 0) for f in frames), default=0)
        summary = {
            "notice": result["notice"],
            "data_source": result["data_source"],
            "detection_backend": result["detection_backend"],
            "peak_total": peak_total,
            "peak_food_court": peak_food,
            "flagged_zones": [z["id"] for z in result["zones"] if z["flagged"]],
        }

        record.update(
            {
                "duration_sec": result["duration_sec"],
                "fps": result["fps"],
                "width": result["width"],
                "height": result["height"],
                "processing_status": "complete" if result["data_source"] == "real_detection" else "fallback",
                "detection_backend": result["detection_backend"],
                "frame_count": len(frames),
                "summary": summary,
            }
        )
        store.save_upload(record)
        store.save_replay_frames(upload_id, frames)

        # Switch active dashboard session to the processed video timeline if requested
        activate = bool(body.get("activate_dashboard", True))
        if activate:
            with state_lock:
                runtime_state["mode"] = "video"
                runtime_state["data_source"] = result["data_source"]
                runtime_state["active_upload_id"] = upload_id
                runtime_state["active_video_name"] = record["filename"]
                runtime_state["active_video_histories"] = result["zone_histories"]
                runtime_state["active_detection_backend"] = result["detection_backend"]
                runtime_state["active_notice"] = result["notice"]
                runtime_state["last_flagged_zones"] = set()

        with state_lock:
            runtime_state["processing"] = {
                "status": "complete" if result["data_source"] == "real_detection" else "fallback",
                "progress": 100,
                "message": result["notice"],
                "updated_at": _now_iso(),
            }

        store.log_event(
            "video_processed",
            f"Processed {record['filename']} ({len(frames)} sampled frames) via {result['detection_backend']}.",
            data_source=result["data_source"],
        )

        # Optionally respect privacy retention setting by removing raw file after processing
        if (
            record.get("source_type") == "uploaded_mp4"
            and body.get("delete_raw_after", False)
            and video_path.exists()
        ):
            video_path.unlink(missing_ok=True)

        return jsonify(
            {
                "upload_id": upload_id,
                "filename": record["filename"],
                "status": record["processing_status"],
                "data_source": result["data_source"],
                "is_simulated": result["data_source"] != "real_detection",
                "detection_backend": result["detection_backend"],
                "notice": result["notice"],
                "frame_count": len(frames),
                "duration_sec": result["duration_sec"],
                "summary": summary,
                "video_url": f"/api/video/{upload_id}",
                "replay_url": f"/api/video/{upload_id}/replay",
            }
        )
    except Exception as exc:
        logger.exception("Video processing failed: %s", exc)
        with state_lock:
            runtime_state["processing"] = {
                "status": "error",
                "progress": 0,
                "message": f"Processing failed: {exc}",
                "updated_at": _now_iso(),
            }
        return jsonify({"error": f"Processing failed: {exc}"}), 500


# ---------------------------------------------------------------------------
# Simulation Controls & Replay / Settings / Reports Endpoints
# ---------------------------------------------------------------------------

@app.route("/api/simulation/tick", methods=["POST"])
def api_sim_tick():
    body = request.get_json(silent=True) or {}
    steps = max(1, min(10, int(body.get("steps", 1))))
    settings = store.get_settings()
    with state_lock:
        if runtime_state["mode"] != "demo":
            runtime_state["mode"] = "demo"
            runtime_state["data_source"] = "simulated"
            runtime_state["active_upload_id"] = None
            runtime_state["active_video_name"] = None
            runtime_state["active_video_histories"] = None
            runtime_state["active_detection_backend"] = None
            runtime_state["active_notice"] = "Running simulated college fest scenario — no real video active."
    simulator.advance(steps=steps, max_history=int(settings.get("max_history_points", 60)))
    return jsonify(_build_dashboard_payload())


@app.route("/api/simulation/reset", methods=["POST"])
def api_sim_reset():
    body = request.get_json(silent=True) or {}
    target_tick = max(0, min(35, int(body.get("target_tick", 0))))
    simulator.reset(target_tick=target_tick)
    with state_lock:
        runtime_state["mode"] = "demo"
        runtime_state["data_source"] = "simulated"
        runtime_state["active_upload_id"] = None
        runtime_state["active_video_name"] = None
        runtime_state["active_video_histories"] = None
        runtime_state["active_detection_backend"] = None
        runtime_state["active_notice"] = (
            "Simulation reset to baseline. Watch Food Court rise across consecutive windows."
            if target_tick == 0
            else "Running simulated college fest scenario."
        )
        runtime_state["last_flagged_zones"] = set()
        runtime_state["processing"] = {
            "status": "idle",
            "progress": 0,
            "message": "Ready (Demo Mode active)",
            "updated_at": _now_iso(),
        }
    store.log_event(
        "simulation_reset",
        f"Demo simulation reset to tick {target_tick}.",
        data_source="simulated",
    )
    return jsonify(_build_dashboard_payload())


@app.route("/api/simulation/scenario", methods=["POST"])
def api_sim_scenario():
    body = request.get_json(silent=True) or {}
    stage = str(body.get("stage", "flagged")).strip().lower()
    if stage not in {"baseline", "buildup", "flagged", "easing"}:
        return jsonify({"error": "stage must be one of: baseline, buildup, flagged, easing"}), 400
    simulator.set_scenario(stage)
    with state_lock:
        runtime_state["mode"] = "demo"
        runtime_state["data_source"] = "simulated"
        runtime_state["active_upload_id"] = None
        runtime_state["active_video_name"] = None
        runtime_state["active_video_histories"] = None
        runtime_state["active_detection_backend"] = None
        runtime_state["active_notice"] = f"Demo scenario jumped to '{stage}' stage (SIMULATED DATA)."
        runtime_state["last_flagged_zones"] = set()
    store.log_event("scenario_jump", f"Jumped to demo scenario stage: {stage}.", data_source="simulated")
    return jsonify(_build_dashboard_payload())


@app.route("/api/uploads", methods=["GET"])
def api_list_uploads():
    _ensure_builtin_demo_replay()
    uploads = store.list_uploads()
    for u in uploads:
        u["video_url"] = f"/api/video/{u['upload_id']}"
        u["replay_url"] = f"/api/video/{u['upload_id']}/replay"
    return jsonify({"uploads": uploads})


@app.route("/api/video/<upload_id>", methods=["GET"])
def api_get_video(upload_id: str):
    _ensure_builtin_demo_replay()
    record = store.get_upload(upload_id)
    if not record:
        return jsonify({"error": "Video not found."}), 404
    stored_path = Path(record["stored_path"]) if record.get("stored_path") else None
    if not stored_path or not stored_path.exists():
        return jsonify({"error": "Raw MP4 file not available on disk (simulated or purged)."}), 404
    mime, _ = mimetypes.guess_type(str(stored_path))
    return _stream_file_with_range(stored_path, mimetype=mime or "video/mp4")


@app.route("/api/video/<upload_id>/replay", methods=["GET"])
def api_get_replay(upload_id: str):
    _ensure_builtin_demo_replay()
    record = store.get_upload(upload_id)
    if not record:
        return jsonify({"error": "Replay not found."}), 404
    frames = store.get_replay_frames(upload_id)
    stored_path = Path(record["stored_path"]) if record.get("stored_path") else None
    has_video = bool(stored_path and stored_path.exists())
    return jsonify(
        {
            "upload_id": upload_id,
            "filename": record["filename"],
            "source_type": record["source_type"],
            "detection_backend": record.get("detection_backend") or "simulated_fallback",
            "data_source": (
                "real_detection"
                if record.get("processing_status") == "complete"
                else "simulated"
            ),
            "is_simulated": record.get("processing_status") != "complete",
            "has_playable_video": has_video,
            "video_url": f"/api/video/{upload_id}" if has_video else None,
            "duration_sec": record.get("duration_sec") or 16.0,
            "fps": record.get("fps") or 1.0,
            "width": record.get("width") or 1280,
            "height": record.get("height") or 720,
            "summary": record.get("summary") or {},
            "frames": frames,
        }
    )


@app.route("/api/uploads/<upload_id>", methods=["DELETE"])
def api_delete_upload(upload_id: str):
    if upload_id == "demo-fest-clip":
        return jsonify({"error": "Built-in demo clip cannot be deleted."}), 400
    record = store.get_upload(upload_id)
    if not record:
        return jsonify({"error": "Upload not found."}), 404
    stored_path = Path(record["stored_path"]) if record.get("stored_path") else None
    if stored_path and stored_path.exists():
        stored_path.unlink(missing_ok=True)
    store.mark_upload_deleted(upload_id)
    with state_lock:
        if runtime_state["active_upload_id"] == upload_id:
            runtime_state["mode"] = "demo"
            runtime_state["data_source"] = "simulated"
            runtime_state["active_upload_id"] = None
            runtime_state["active_video_name"] = None
            runtime_state["active_video_histories"] = None
            runtime_state["active_detection_backend"] = None
            runtime_state["active_notice"] = "Uploaded footage deleted; returned to Demo Mode."
    store.log_event("raw_footage_deleted", f"Deleted raw footage {record['filename']} (privacy control).", data_source="privacy")
    return jsonify({"deleted": True, "upload_id": upload_id})


@app.route("/api/settings", methods=["GET", "PUT"])
def api_settings():
    if request.method == "GET":
        return jsonify({"settings": store.get_settings(), "defaults": DEFAULT_SETTINGS})

    body = request.get_json(silent=True) or {}
    updates: Dict[str, Any] = {}
    int_ranges = {
        "rolling_window_size": (1, 10),
        "consecutive_windows": (1, 8),
        "tick_interval_seconds": (1, 30),
        "max_history_points": (20, 120),
    }
    float_ranges = {
        "count_rise_threshold": (0.2, 20.0),
        "incoming_rise_threshold": (0.2, 15.0),
        "stable_band": (0.5, 10.0),
        "simulation_speed": (0.5, 4.0),
    }
    for k, (lo, hi) in int_ranges.items():
        if k in body:
            try:
                updates[k] = max(lo, min(hi, int(body[k])))
            except (TypeError, ValueError):
                return jsonify({"error": f"Invalid integer value for {k}"}), 400
    for k, (lo, hi) in float_ranges.items():
        if k in body:
            try:
                updates[k] = round(max(lo, min(hi, float(body[k]))), 2)
            except (TypeError, ValueError):
                return jsonify({"error": f"Invalid numeric value for {k}"}), 400
    for k in ("auto_tick_enabled", "retain_raw_uploads"):
        if k in body:
            updates[k] = bool(body[k])

    new_settings = store.update_settings(updates)
    store.log_event("settings_updated", f"Updated analytics parameters: {', '.join(updates.keys()) or 'none'}.", data_source="config")
    return jsonify({"settings": new_settings})


@app.route("/api/reports", methods=["GET"])
def api_reports():
    fmt = request.args.get("format", "json").lower()
    payload = _build_dashboard_payload()
    events = store.get_recent_events(limit=50)

    if fmt == "csv":
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(
            [
                "label",
                "timestamp",
                "data_source",
                "total",
                "total_rolling",
                "main_gate",
                "main_gate_in",
                "main_gate_out",
                "food_court",
                "food_court_in",
                "food_court_out",
                "stage",
                "stage_in",
                "stage_out",
            ]
        )
        src = payload["session"]["data_source"]
        for row in payload["time_series"]:
            writer.writerow(
                [
                    row.get("label", ""),
                    row.get("timestamp", ""),
                    src,
                    row.get("total", 0),
                    row.get("total_rolling", 0),
                    row.get("main_gate", 0),
                    row.get("main_gate_in", 0),
                    row.get("main_gate_out", 0),
                    row.get("food_court", 0),
                    row.get("food_court_in", 0),
                    row.get("food_court_out", 0),
                    row.get("stage", 0),
                    row.get("stage_in", 0),
                    row.get("stage_out", 0),
                ]
            )
        return Response(
            buf.getvalue(),
            mimetype="text/csv",
            headers={"Content-Disposition": "attachment; filename=crowdecho-report.csv"},
        )

    return jsonify(
        {
            "report_generated_at": _now_iso(),
            "session": payload["session"],
            "stats": payload["stats"],
            "zones": payload["zones"],
            "alerts": payload["alerts"],
            "time_series": payload["time_series"],
            "events": events,
            "privacy": payload["privacy"],
            "settings": payload["settings"],
        }
    )


if __name__ == "__main__":
    _ensure_builtin_demo_replay()
    port = int(os.environ.get("PORT", "5001"))
    logger.info("Starting CrowdEcho API on http://127.0.0.1:%d", port)
    logger.info("CV Capabilities: %s", get_cv_capabilities())
    app.run(host="127.0.0.1", port=port, debug=False)
