"""
CrowdEcho Computer Vision Detection Pipeline
--------------------------------------------
Privacy-conscious aggregate person detection using:
  1. Pretrained YOLO (ultralytics, class 0 = person) + OpenCV (preferred)
  2. OpenCV HOG default people detector (lightweight CV fallback)
  3. Clearly labeled simulated-frame fallback (if OpenCV/YOLO unavailable)

Strictly NO face recognition, NO biometric extraction, and NO persistent
individual identity tracking. Only anonymous bounding centers and zone
aggregates are emitted.
"""

from __future__ import annotations

import logging
import math
import random
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

import numpy as np

from analytics import ZONE_DEFINITIONS, analyze_zone_series

logger = logging.getLogger("crowdecho.detector")

# Optional imports detected safely at runtime
try:
    import cv2  # type: ignore
    CV2_AVAILABLE = True
except Exception:
    cv2 = None  # type: ignore
    CV2_AVAILABLE = False

try:
    from ultralytics import YOLO  # type: ignore
    ULTRALYTICS_AVAILABLE = True
except Exception:
    YOLO = None  # type: ignore
    ULTRALYTICS_AVAILABLE = False

MODEL_CACHE: Dict[str, Any] = {}


HOG_AVAILABLE = bool(
    CV2_AVAILABLE
    and hasattr(cv2, "HOGDescriptor")
    and hasattr(cv2, "HOGDescriptor_getDefaultPeopleDetector")
)


def get_cv_capabilities() -> Dict[str, Any]:
    if CV2_AVAILABLE and ULTRALYTICS_AVAILABLE:
        preferred = "yolov8"
    elif HOG_AVAILABLE:
        preferred = "opencv_hog"
    elif CV2_AVAILABLE:
        preferred = "opencv_motion_contour"
    else:
        preferred = "simulated_fallback"
    return {
        "opencv_available": CV2_AVAILABLE,
        "opencv_version": getattr(cv2, "__version__", None) if CV2_AVAILABLE else None,
        "hog_available": HOG_AVAILABLE,
        "yolo_available": ULTRALYTICS_AVAILABLE,
        "preferred_backend": preferred,
        "privacy_mode": "aggregate_person_boxes_only",
        "face_recognition": False,
        "identity_tracking": False,
    }


def _assign_zone(cx_norm: float) -> str:
    for z in ZONE_DEFINITIONS:
        box = z["video_zone_box"]
        if box["x1"] <= cx_norm < box["x2"]:
            return z["id"]
    return ZONE_DEFINITIONS[-1]["id"]


def _load_yolo_model(model_name: str = "yolov8n.pt"):
    if not ULTRALYTICS_AVAILABLE:
        return None
    if model_name not in MODEL_CACHE:
        logger.info("Loading pretrained YOLO model: %s", model_name)
        MODEL_CACHE[model_name] = YOLO(model_name)
    return MODEL_CACHE[model_name]


def _estimate_flows(
    prev_counts: Dict[str, int],
    curr_counts: Dict[str, int],
    zone_id: str,
) -> Dict[str, int]:
    """
    Estimate aggregate incoming/outgoing movement solely from zone count
    deltas plus baseline ambient turnover — never by tracking individual IDs.
    """
    prev = prev_counts.get(zone_id, curr_counts[zone_id])
    curr = curr_counts[zone_id]
    delta = curr - prev
    ambient = max(1, int(round(max(prev, curr) * 0.14)))
    if delta >= 0:
        return {"incoming": ambient + delta, "outgoing": ambient}
    return {"incoming": ambient, "outgoing": ambient + abs(delta)}


def _simulate_replay_frames(
    duration_sec: float = 24.0,
    fps_sample: float = 1.0,
    reason: str = "Simulated demo replay (no CV backend or model weights available)",
) -> Dict[str, Any]:
    """
    Generate realistic synthetic frame-by-frame anonymous detection overlays
    so Video Replay and upload workflows work smoothly even offline.
    """
    total_frames = max(12, min(48, int(round(duration_sec * fps_sample))))
    frames: List[Dict[str, Any]] = []
    zone_histories: Dict[str, List[Dict[str, Any]]] = {z["id"]: [] for z in ZONE_DEFINITIONS}
    prev_counts: Dict[str, int] = {}

    for idx in range(total_frames):
        t_sec = round(idx / max(0.25, fps_sample), 2)
        progress = idx / max(1, total_frames - 1)
        rng = random.Random(2026 + idx * 31)

        # Synthetic narrative: Food Court rises steadily over the clip
        gate_n = int(round(10 + 3 * math.sin(progress * math.pi * 2)))
        food_n = int(round(8 + 20 * (progress ** 1.15) + math.sin(idx * 0.8)))
        stage_n = int(round(16 + 6 * math.sin(progress * math.pi * 1.4 - 0.5)))

        counts = {
            "main-gate": max(3, gate_n),
            "food-court": max(4, food_n),
            "stage": max(6, stage_n),
        }

        detections: List[Dict[str, Any]] = []
        for z in ZONE_DEFINITIONS:
            zid = z["id"]
            box = z["video_zone_box"]
            for _ in range(counts[zid]):
                cx = rng.uniform(box["x1"] + 0.03, box["x2"] - 0.03)
                cy = rng.uniform(0.22, 0.88)
                w = rng.uniform(0.025, 0.042)
                h = rng.uniform(0.08, 0.14)
                detections.append(
                    {
                        "x": round(max(0.0, cx - w / 2), 4),
                        "y": round(max(0.0, cy - h / 2), 4),
                        "w": round(w, 4),
                        "h": round(h, 4),
                        "cx": round(cx, 4),
                        "cy": round(cy, 4),
                        "confidence": round(rng.uniform(0.68, 0.94), 2),
                        "zone_id": zid,
                    }
                )

        flows_by_zone: Dict[str, Dict[str, int]] = {}
        for z in ZONE_DEFINITIONS:
            zid = z["id"]
            flow = _estimate_flows(prev_counts, counts, zid)
            flows_by_zone[zid] = flow
            zone_histories[zid].append(
                {
                    "tick": idx,
                    "label": f"{int(t_sec // 60):02d}:{int(t_sec % 60):02d}",
                    "timestamp": f"+{t_sec:.1f}s",
                    "count": counts[zid],
                    "incoming": flow["incoming"],
                    "outgoing": flow["outgoing"],
                }
            )

        prev_counts = dict(counts)
        frames.append(
            {
                "frame_index": idx,
                "timestamp_sec": t_sec,
                "label": f"{int(t_sec // 60):02d}:{int(t_sec % 60):02d}",
                "total_people": sum(counts.values()),
                "zone_counts": counts,
                "zone_flows": flows_by_zone,
                "detections": detections,
                "data_source": "simulated",
            }
        )

    return {
        "detection_backend": "simulated_fallback",
        "data_source": "simulated",
        "notice": reason,
        "duration_sec": duration_sec,
        "fps": fps_sample,
        "width": 1280,
        "height": 720,
        "frames": frames,
        "zone_histories": zone_histories,
    }


def generate_demo_clip_mp4(output_path: Path, duration_sec: int = 16, fps: int = 12) -> bool:
    """
    Generate a clean synthetic overhead college-fest MP4 clip when OpenCV is
    available so Video Replay works with a genuine playable MP4 out of the box.
    """
    if not CV2_AVAILABLE:
        return False
    try:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        width, height = 960, 540
        fourcc = cv2.VideoWriter_fourcc(*"avc1")
        writer = cv2.VideoWriter(str(output_path), fourcc, float(fps), (width, height))
        if not writer.isOpened():
            fourcc = cv2.VideoWriter_fourcc(*"mp4v")
            writer = cv2.VideoWriter(str(output_path), fourcc, float(fps), (width, height))
        if not writer.isOpened():
            return False

        total = duration_sec * fps
        rng = random.Random(77)
        # Persistent particles ONLY for rendering a synthetic demo scene
        particles = []
        for _ in range(38):
            zone = rng.choice(["main-gate", "food-court", "stage"])
            particles.append(
                {
                    "x": rng.uniform(0.06, 0.94),
                    "y": rng.uniform(0.18, 0.88),
                    "vx": rng.uniform(0.0005, 0.0022),
                    "vy": rng.uniform(-0.0012, 0.0012),
                    "target_zone": zone,
                }
            )

        for i in range(total):
            frame = np.full((height, width, 3), (20, 14, 10), dtype=np.uint8)
            # Subtle grid lines
            for gx in range(0, width, 48):
                cv2.line(frame, (gx, 0), (gx, height), (36, 26, 18), 1)
            for gy in range(0, height, 48):
                cv2.line(frame, (0, gy), (width, gy), (36, 26, 18), 1)

            # Zone divider regions
            zones_px = [
                (0, width // 3, "MAIN GATE", (248, 189, 56)),
                (width // 3, (width * 2) // 3, "FOOD COURT", (238, 211, 34)),
                ((width * 2) // 3, width, "STAGE", (246, 130, 59)),
            ]
            for x1, x2, label, bgr in zones_px:
                cv2.rectangle(frame, (x1 + 12, 46), (x2 - 12, height - 28), bgr, 1)
                cv2.putText(
                    frame,
                    label,
                    (x1 + 24, 34),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.58,
                    bgr,
                    1,
                    cv2.LINE_AA,
                )

            # Move anonymous silhouettes gently into Food Court over time
            progress = i / max(1, total - 1)
            for idx, p in enumerate(particles):
                if idx % 2 == 0 and progress > 0.15:
                    target_x = 0.42 + (idx % 9) * 0.02
                    p["x"] += (target_x - p["x"]) * 0.014
                else:
                    p["x"] += p["vx"]
                    if p["x"] > 0.94 or p["x"] < 0.06:
                        p["vx"] *= -1
                p["y"] += p["vy"]
                if p["y"] > 0.88 or p["y"] < 0.18:
                    p["vy"] *= -1
                px = int(p["x"] * width)
                py = int(p["y"] * height)
                cv2.circle(frame, (px, py - 8), 5, (230, 215, 195), -1, cv2.LINE_AA)
                cv2.ellipse(frame, (px, py + 4), (7, 10), 0, 0, 360, (195, 165, 120), -1, cv2.LINE_AA)

            cv2.putText(
                frame,
                f"SIMULATED OVERHEAD DEMO FOOTAGE  |  T+{i / fps:04.1f}s  |  NO REAL IDENTITIES",
                (18, height - 8),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.42,
                (160, 180, 200),
                1,
                cv2.LINE_AA,
            )
            writer.write(frame)

        writer.release()
        return output_path.exists() and output_path.stat().st_size > 1000
    except Exception as exc:
        logger.warning("Failed to generate synthetic demo MP4: %s", exc)
        return False


def process_video_file(
    video_path: Path,
    settings: Dict[str, Any],
    sample_every_sec: float = 1.0,
    max_sampled_frames: int = 40,
    progress_cb: Optional[Callable[[int, int], None]] = None,
    force_simulated: bool = False,
) -> Dict[str, Any]:
    """
    Process an uploaded MP4 using OpenCV + pretrained YOLO person detection,
    falling back gracefully to OpenCV HOG or clearly labeled simulated mode.
    """
    if force_simulated or not CV2_AVAILABLE or not video_path.exists():
        reason = (
            "Simulated replay requested."
            if force_simulated
            else (
                "OpenCV is not installed in this Python environment; "
                "using clearly labeled simulated-data fallback."
                if not CV2_AVAILABLE
                else "Video file unavailable; falling back to simulated data."
            )
        )
        result = _simulate_replay_frames(reason=reason)
        zones_analyzed = [
            analyze_zone_series(z, result["zone_histories"][z["id"]], settings)
            for z in ZONE_DEFINITIONS
        ]
        result["zones"] = zones_analyzed
        return result

    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        result = _simulate_replay_frames(
            reason="Could not decode the uploaded MP4 with OpenCV; showing simulated fallback."
        )
        result["zones"] = [
            analyze_zone_series(z, result["zone_histories"][z["id"]], settings)
            for z in ZONE_DEFINITIONS
        ]
        return result

    try:
        fps = float(cap.get(cv2.CAP_PROP_FPS) or 25.0)
        if fps <= 0 or math.isnan(fps):
            fps = 25.0
        total_raw_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 1280)
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 720)
        duration_sec = round(total_raw_frames / fps, 2) if total_raw_frames > 0 else 0.0

        # Compute stride so we sample cleanly without exceeding max_sampled_frames
        frame_step = max(1, int(round(fps * max(0.25, sample_every_sec))))
        if total_raw_frames > 0 and (total_raw_frames // frame_step) > max_sampled_frames:
            frame_step = max(1, total_raw_frames // max_sampled_frames)

        # Select detector: YOLOv8 (preferred) -> OpenCV HOG -> OpenCV Motion Contours
        yolo_model = None
        hog = None
        bg_sub = None
        if ULTRALYTICS_AVAILABLE:
            try:
                yolo_model = _load_yolo_model("yolov8n.pt")
            except Exception as exc:
                logger.warning("YOLO unavailable (%s); trying OpenCV fallback.", exc)

        if yolo_model is not None:
            detection_backend = "yolov8"
            notice = "Processed using pretrained YOLOv8n person detection (class 0 only, no identity tracking)."
        elif HOG_AVAILABLE:
            detection_backend = "opencv_hog"
            hog = cv2.HOGDescriptor()
            hog.setSVMDetector(cv2.HOGDescriptor_getDefaultPeopleDetector())
            notice = "Processed using OpenCV HOG person detector (install ultralytics for YOLOv8)."
        else:
            detection_backend = "opencv_motion_contour"
            bg_sub = cv2.createBackgroundSubtractorMOG2(history=120, varThreshold=32, detectShadows=False)
            notice = (
                "Processed using OpenCV MOG2 foreground motion blob estimator "
                "(approximate silhouettes only; install ultralytics for pretrained YOLOv8n)."
            )

        frames: List[Dict[str, Any]] = []
        zone_histories: Dict[str, List[Dict[str, Any]]] = {z["id"]: [] for z in ZONE_DEFINITIONS}
        prev_counts: Dict[str, int] = {}

        est_samples = max(1, (total_raw_frames // frame_step) if total_raw_frames > 0 else max_sampled_frames)
        raw_idx = 0
        sampled_idx = 0

        while sampled_idx < max_sampled_frames:
            ok, frame = cap.read()
            if not ok:
                break

            if raw_idx % frame_step != 0:
                raw_idx += 1
                continue

            t_sec = round(raw_idx / fps, 2)
            fh, fw = frame.shape[:2]
            detections: List[Dict[str, Any]] = []
            counts = {z["id"]: 0 for z in ZONE_DEFINITIONS}

            if yolo_model is not None:
                results = yolo_model.predict(
                    source=frame,
                    classes=[0],  # person class ONLY
                    conf=0.28,
                    verbose=False,
                    imgsz=640,
                )
                for res in results:
                    boxes = getattr(res, "boxes", None)
                    if boxes is None:
                        continue
                    xyxy = boxes.xyxy.cpu().numpy() if hasattr(boxes.xyxy, "cpu") else np.asarray(boxes.xyxy)
                    confs = boxes.conf.cpu().numpy() if hasattr(boxes.conf, "cpu") else np.asarray(boxes.conf)
                    for box_coords, conf in zip(xyxy, confs):
                        x1, y1, x2, y2 = [float(v) for v in box_coords]
                        nx1 = max(0.0, min(1.0, x1 / fw))
                        ny1 = max(0.0, min(1.0, y1 / fh))
                        nw = max(0.005, min(1.0 - nx1, (x2 - x1) / fw))
                        nh = max(0.005, min(1.0 - ny1, (y2 - y1) / fh))
                        cx = nx1 + nw / 2.0
                        cy = ny1 + nh / 2.0
                        zid = _assign_zone(cx)
                        counts[zid] += 1
                        detections.append(
                            {
                                "x": round(nx1, 4),
                                "y": round(ny1, 4),
                                "w": round(nw, 4),
                                "h": round(nh, 4),
                                "cx": round(cx, 4),
                                "cy": round(cy, 4),
                                "confidence": round(float(conf), 2),
                                "zone_id": zid,
                            }
                        )
            elif hog is not None:
                # Resize wide frames for snappy CPU inference
                scale = min(1.0, 640.0 / max(1, fw))
                small = cv2.resize(frame, (int(fw * scale), int(fh * scale))) if scale < 1.0 else frame
                rects, weights = hog.detectMultiScale(
                    small,
                    winStride=(8, 8),
                    padding=(8, 8),
                    scale=1.05,
                )
                sh, sw = small.shape[:2]
                for (rx, ry, rw, rh), weight in zip(rects, weights):
                    conf = float(min(0.99, max(0.15, float(np.asarray(weight).item()) / 2.5)))
                    nx1 = max(0.0, min(1.0, rx / sw))
                    ny1 = max(0.0, min(1.0, ry / sh))
                    nw = max(0.01, min(1.0 - nx1, rw / sw))
                    nh = max(0.01, min(1.0 - ny1, rh / sh))
                    cx = nx1 + nw / 2.0
                    cy = ny1 + nh / 2.0
                    zid = _assign_zone(cx)
                    counts[zid] += 1
                    detections.append(
                        {
                            "x": round(nx1, 4),
                            "y": round(ny1, 4),
                            "w": round(nw, 4),
                            "h": round(nh, 4),
                            "cx": round(cx, 4),
                            "cy": round(cy, 4),
                            "confidence": round(conf, 2),
                            "zone_id": zid,
                        }
                    )
            elif bg_sub is not None:
                scale = min(1.0, 640.0 / max(1, fw))
                small = cv2.resize(frame, (int(fw * scale), int(fh * scale))) if scale < 1.0 else frame
                mask = bg_sub.apply(small)
                kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
                mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
                contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
                sh, sw = small.shape[:2]
                min_area = max(35.0, (sw * sh) * 0.00018)
                max_area = (sw * sh) * 0.12
                for cnt in contours:
                    area = cv2.contourArea(cnt)
                    if area < min_area or area > max_area:
                        continue
                    rx, ry, rw, rh = cv2.boundingRect(cnt)
                    nx1 = max(0.0, min(1.0, rx / sw))
                    ny1 = max(0.0, min(1.0, ry / sh))
                    nw = max(0.01, min(1.0 - nx1, rw / sw))
                    nh = max(0.015, min(1.0 - ny1, rh / sh))
                    cx = nx1 + nw / 2.0
                    cy = ny1 + nh / 2.0
                    zid = _assign_zone(cx)
                    counts[zid] += 1
                    detections.append(
                        {
                            "x": round(nx1, 4),
                            "y": round(ny1, 4),
                            "w": round(nw, 4),
                            "h": round(nh, 4),
                            "cx": round(cx, 4),
                            "cy": round(cy, 4),
                            "confidence": 0.58,
                            "zone_id": zid,
                        }
                    )

            flows_by_zone: Dict[str, Dict[str, int]] = {}
            for z in ZONE_DEFINITIONS:
                zid = z["id"]
                flow = _estimate_flows(prev_counts, counts, zid)
                flows_by_zone[zid] = flow
                zone_histories[zid].append(
                    {
                        "tick": sampled_idx,
                        "label": f"{int(t_sec // 60):02d}:{int(t_sec % 60):02d}",
                        "timestamp": f"+{t_sec:.1f}s",
                        "count": counts[zid],
                        "incoming": flow["incoming"],
                        "outgoing": flow["outgoing"],
                    }
                )

            prev_counts = dict(counts)
            frames.append(
                {
                    "frame_index": sampled_idx,
                    "timestamp_sec": t_sec,
                    "label": f"{int(t_sec // 60):02d}:{int(t_sec % 60):02d}",
                    "total_people": sum(counts.values()),
                    "zone_counts": counts,
                    "zone_flows": flows_by_zone,
                    "detections": detections,
                    "data_source": "real_detection",
                }
            )
            sampled_idx += 1
            raw_idx += 1
            if progress_cb:
                progress_cb(sampled_idx, est_samples)

        if not frames:
            fallback = _simulate_replay_frames(
                reason="Uploaded video yielded 0 readable frames; falling back to simulated data."
            )
            fallback["zones"] = [
                analyze_zone_series(z, fallback["zone_histories"][z["id"]], settings)
                for z in ZONE_DEFINITIONS
            ]
            return fallback

        zones_analyzed = [
            analyze_zone_series(z, zone_histories[z["id"]], settings)
            for z in ZONE_DEFINITIONS
        ]
        return {
            "detection_backend": detection_backend,
            "data_source": "real_detection",
            "notice": notice,
            "duration_sec": duration_sec or frames[-1]["timestamp_sec"],
            "fps": round(fps, 2),
            "width": width,
            "height": height,
            "frames": frames,
            "zone_histories": zone_histories,
            "zones": zones_analyzed,
        }
    finally:
        cap.release()
