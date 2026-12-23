"""
CrowdEcho Analytics Engine
--------------------------
Implements rolling-window density analysis, trend classification,
and transparent demo-rule congestion flagging.

NOTE: These rules are educational hackathon heuristics, NOT certified
crowd safety or emergency prediction thresholds.
"""

from __future__ import annotations

from typing import Any, Dict, List, Tuple
import numpy as np

DEFAULT_SETTINGS: Dict[str, Any] = {
    "rolling_window_size": 3,          # samples per rolling mean window
    "consecutive_windows": 3,          # consecutive rising windows required to flag
    "count_rise_threshold": 2.0,       # min people increase between rolling windows
    "incoming_rise_threshold": 1.0,    # min incoming flow/min increase between windows
    "stable_band": 2.0,                # absolute delta considered "stable"
    "auto_tick_enabled": True,
    "tick_interval_seconds": 3,
    "retain_raw_uploads": False,       # privacy-first default hint
    "max_history_points": 60,
    "simulation_speed": 1.0,
}

ZONE_DEFINITIONS: List[Dict[str, Any]] = [
    {
        "id": "main-gate",
        "name": "Main Gate",
        "short_name": "Gate",
        "description": "Primary entry and exit checkpoint on the west side of the festival grounds.",
        "area_sqm": 220,
        "demo_soft_capacity": 90,
        "color": "#38bdf8",  # cyan-400
        "bounds": {"x": 0.04, "y": 0.22, "w": 0.24, "h": 0.56},
        "video_zone_box": {"x1": 0.0, "y1": 0.0, "x2": 0.33, "y2": 1.0},
    },
    {
        "id": "food-court",
        "name": "Food Court",
        "short_name": "Food",
        "description": "Central dining plaza between the main gate corridor and stage concourse.",
        "area_sqm": 180,
        "demo_soft_capacity": 85,
        "color": "#22d3ee",  # electric cyan
        "bounds": {"x": 0.34, "y": 0.14, "w": 0.31, "h": 0.72},
        "video_zone_box": {"x1": 0.33, "y1": 0.0, "x2": 0.67, "y2": 1.0},
    },
    {
        "id": "stage",
        "name": "Stage",
        "short_name": "Stage",
        "description": "Main amphitheater and performance lawn on the east side.",
        "area_sqm": 340,
        "demo_soft_capacity": 160,
        "color": "#3b82f6",  # electric blue
        "bounds": {"x": 0.71, "y": 0.18, "w": 0.25, "h": 0.64},
        "video_zone_box": {"x1": 0.67, "y1": 0.0, "x2": 1.0, "y2": 1.0},
    },
]

ZONE_BY_ID: Dict[str, Dict[str, Any]] = {z["id"]: z for z in ZONE_DEFINITIONS}


def _compute_rolling_means(values: List[float], window_size: int) -> List[float]:
    if not values:
        return []
    w = max(1, int(window_size))
    arr = np.asarray(values, dtype=float)
    out: List[float] = []
    for i in range(len(arr)):
        start = max(0, i - w + 1)
        out.append(float(np.mean(arr[start : i + 1])))
    return out


def _classify_trend(delta: float, stable_band: float) -> str:
    if delta > stable_band:
        return "rising"
    if delta < -stable_band:
        return "falling"
    return "stable"


def analyze_zone_series(
    zone_meta: Dict[str, Any],
    history: List[Dict[str, Any]],
    settings: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Compute rolling-window metrics, trend labels, and transparent
    congestion-review evidence for a single zone.
    """
    window_size = max(1, int(settings.get("rolling_window_size", 3)))
    consecutive_req = max(1, int(settings.get("consecutive_windows", 3)))
    count_rise_thr = float(settings.get("count_rise_threshold", 2.0))
    in_rise_thr = float(settings.get("incoming_rise_threshold", 1.0))
    stable_band = float(settings.get("stable_band", 2.0))

    counts = [float(p.get("count", 0)) for p in history]
    incoming = [float(p.get("incoming", 0)) for p in history]
    outgoing = [float(p.get("outgoing", 0)) for p in history]

    rolling_counts = _compute_rolling_means(counts, window_size)
    rolling_in = _compute_rolling_means(incoming, window_size)
    rolling_out = _compute_rolling_means(outgoing, window_size)

    latest_count = int(round(counts[-1])) if counts else 0
    latest_in = int(round(incoming[-1])) if incoming else 0
    latest_out = int(round(outgoing[-1])) if outgoing else 0
    net_flow = latest_in - latest_out

    area_sqm = float(zone_meta.get("area_sqm", 200))
    soft_cap = float(zone_meta.get("demo_soft_capacity", 100))
    density_per_100sqm = round((latest_count / area_sqm) * 100.0, 1) if area_sqm > 0 else 0.0
    utilization_pct = round(min(130.0, (latest_count / soft_cap) * 100.0), 1) if soft_cap > 0 else 0.0

    # Compare consecutive rolling windows (step = 1 sample) to evaluate persistence
    count_delta = (rolling_counts[-1] - rolling_counts[-2]) if len(rolling_counts) >= 2 else 0.0
    in_delta = (rolling_in[-1] - rolling_in[-2]) if len(rolling_in) >= 2 else 0.0
    out_delta = (rolling_out[-1] - rolling_out[-2]) if len(rolling_out) >= 2 else 0.0

    density_trend = _classify_trend(count_delta, max(0.8, stable_band * 0.5))
    incoming_trend = _classify_trend(in_delta, max(0.6, in_rise_thr * 0.5))
    outgoing_trend = _classify_trend(out_delta, max(0.6, in_rise_thr * 0.5))

    # Build transparent window-by-window evidence from the end backwards
    evidence_windows: List[Dict[str, Any]] = []
    n = len(history)
    max_inspect = min(n, max(consecutive_req + 2, 5))
    start_idx = max(0, n - max_inspect)
    for i in range(start_idx, n):
        c_delta_i = (rolling_counts[i] - rolling_counts[i - 1]) if i > 0 else 0.0
        in_delta_i = (rolling_in[i] - rolling_in[i - 1]) if i > 0 else 0.0
        out_delta_i = (rolling_out[i] - rolling_out[i - 1]) if i > 0 else 0.0
        c_rising = i > 0 and c_delta_i >= count_rise_thr
        in_rising = i > 0 and in_delta_i >= in_rise_thr
        both_rising = c_rising and in_rising
        evidence_windows.append(
            {
                "tick": history[i].get("tick", i),
                "label": history[i].get("label", f"T{i}"),
                "timestamp": history[i].get("timestamp", ""),
                "raw_count": int(round(counts[i])),
                "rolling_count": round(rolling_counts[i], 1),
                "count_delta": round(c_delta_i, 2),
                "raw_incoming": int(round(incoming[i])),
                "rolling_incoming": round(rolling_in[i], 1),
                "incoming_delta": round(in_delta_i, 2),
                "raw_outgoing": int(round(outgoing[i])),
                "rolling_outgoing": round(rolling_out[i], 1),
                "outgoing_delta": round(out_delta_i, 2),
                "count_rising": bool(c_rising),
                "incoming_rising": bool(in_rising),
                "meets_demo_rule": bool(both_rising),
            }
        )

    # Count trailing consecutive windows where BOTH rolling count & rolling incoming rise
    consecutive_count_rising = 0
    for i in range(n - 1, 0, -1):
        if (rolling_counts[i] - rolling_counts[i - 1]) >= count_rise_thr:
            consecutive_count_rising += 1
        else:
            break

    consecutive_in_rising = 0
    for i in range(n - 1, 0, -1):
        if (rolling_in[i] - rolling_in[i - 1]) >= in_rise_thr:
            consecutive_in_rising += 1
        else:
            break

    consecutive_both = 0
    for i in range(n - 1, 0, -1):
        c_ok = (rolling_counts[i] - rolling_counts[i - 1]) >= count_rise_thr
        in_ok = (rolling_in[i] - rolling_in[i - 1]) >= in_rise_thr
        if c_ok and in_ok:
            consecutive_both += 1
        else:
            break

    flagged = consecutive_both >= consecutive_req
    if flagged:
        status = "review"
        status_label = "Potential Congestion – Review This Zone"
    elif consecutive_both >= 1 or (density_trend == "rising" and incoming_trend == "rising"):
        status = "watch"
        status_label = "Rising Trend – Monitoring"
    elif density_trend == "falling":
        status = "easing"
        status_label = "Easing"
    else:
        status = "normal"
        status_label = "Stable"

    reasons: List[str] = []
    if flagged:
        reasons.append(
            f"Rolling estimated count increased by ≥{count_rise_thr:g} people/window for "
            f"{consecutive_count_rising} consecutive window(s) (latest delta: {count_delta:+.1f})."
        )
        reasons.append(
            f"Rolling incoming flow increased by ≥{in_rise_thr:g}/min per window for "
            f"{consecutive_in_rising} consecutive window(s) (latest delta: {in_delta:+.1f})."
        )
        reasons.append(
            f"Both conditions persisted together for {consecutive_both}/{consecutive_req} "
            f"configured consecutive windows."
        )
        if net_flow > 0:
            reasons.append(
                f"Net inflow is currently +{net_flow} people/min ({latest_in} in vs {latest_out} out)."
            )
    elif status == "watch":
        reasons.append(
            f"Early upward pattern: {consecutive_both}/{consecutive_req} consecutive window(s) "
            f"meet both rising-count and rising-inflow demo criteria."
        )
        reasons.append(
            f"Latest rolling deltas: count {count_delta:+.1f}, incoming {in_delta:+.1f}/min."
        )
    else:
        reasons.append(
            f"Demo flag rule not triggered ({consecutive_both}/{consecutive_req} consecutive windows "
            f"with both rising count and rising inflow)."
        )

    return {
        **zone_meta,
        "estimated_count": latest_count,
        "rolling_count": round(rolling_counts[-1], 1) if rolling_counts else 0.0,
        "density_per_100sqm": density_per_100sqm,
        "utilization_pct": utilization_pct,
        "incoming": latest_in,
        "outgoing": latest_out,
        "rolling_incoming": round(rolling_in[-1], 1) if rolling_in else 0.0,
        "rolling_outgoing": round(rolling_out[-1], 1) if rolling_out else 0.0,
        "net_flow": net_flow,
        "count_delta": round(count_delta, 2),
        "incoming_delta": round(in_delta, 2),
        "outgoing_delta": round(out_delta, 2),
        "density_trend": density_trend,
        "incoming_trend": incoming_trend,
        "outgoing_trend": outgoing_trend,
        "status": status,
        "status_label": status_label,
        "flagged": flagged,
        "consecutive_count_rising": consecutive_count_rising,
        "consecutive_incoming_rising": consecutive_in_rising,
        "consecutive_both_rising": consecutive_both,
        "required_consecutive_windows": consecutive_req,
        "evidence": {
            "summary": status_label,
            "rule_description": (
                f"Demo Rule: Flag when rolling estimated count rises (≥{count_rise_thr:g}/window) "
                f"AND rolling incoming flow rises (≥{in_rise_thr:g}/window) for {consecutive_req} "
                f"consecutive {window_size}-sample rolling windows."
            ),
            "disclaimer": (
                "Educational prototype heuristic only — NOT a validated crowd safety "
                "or emergency prediction threshold."
            ),
            "reasons": reasons,
            "windows": evidence_windows,
        },
        "sparkline": [
            {
                "label": history[idx].get("label", ""),
                "count": int(round(counts[idx])),
                "rolling": round(rolling_counts[idx], 1),
                "incoming": int(round(incoming[idx])),
                "outgoing": int(round(outgoing[idx])),
            }
            for idx in range(max(0, len(history) - 24), len(history))
        ],
    }


def compute_dashboard_summary(
    zones: List[Dict[str, Any]],
    zone_histories: Dict[str, List[Dict[str, Any]]],
    settings: Dict[str, Any],
) -> Tuple[Dict[str, Any], List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Build KPI summary, merged time-series array for charts, and ordered congestion alerts.
    """
    total_people = sum(z["estimated_count"] for z in zones)
    active_zones = len(zones)
    flagged_zones = [z for z in zones if z["flagged"]]
    watch_zones = [z for z in zones if z["status"] == "watch"]

    # Determine overall density trend from merged recent totals
    lengths = [len(zone_histories.get(z["id"], [])) for z in zones]
    common_len = min(lengths) if lengths else 0
    window_size = max(1, int(settings.get("rolling_window_size", 3)))
    stable_band = float(settings.get("stable_band", 2.0))

    time_series: List[Dict[str, Any]] = []
    totals: List[float] = []
    for i in range(common_len):
        sample_total = 0.0
        sample_in = 0.0
        sample_out = 0.0
        point: Dict[str, Any] = {}
        for z in zones:
            zid = z["id"]
            h = zone_histories[zid][i]
            if not point:
                point["tick"] = h.get("tick", i)
                point["label"] = h.get("label", f"T{i}")
                point["timestamp"] = h.get("timestamp", "")
            c = float(h.get("count", 0))
            inc = float(h.get("incoming", 0))
            out = float(h.get("outgoing", 0))
            sample_total += c
            sample_in += inc
            sample_out += out
            key = zid.replace("-", "_")
            point[key] = int(round(c))
            point[f"{key}_in"] = int(round(inc))
            point[f"{key}_out"] = int(round(out))
        totals.append(sample_total)
        point["total"] = int(round(sample_total))
        point["total_in"] = int(round(sample_in))
        point["total_out"] = int(round(sample_out))
        time_series.append(point)

    rolling_totals = _compute_rolling_means(totals, window_size)
    for i, pt in enumerate(time_series):
        pt["total_rolling"] = round(rolling_totals[i], 1)

    overall_delta = (rolling_totals[-1] - rolling_totals[-2]) if len(rolling_totals) >= 2 else 0.0
    overall_trend = _classify_trend(overall_delta, stable_band * 1.5)

    # Compute inter-zone aggregate flows for SVG venue map arrows
    gate = next((z for z in zones if z["id"] == "main-gate"), None)
    food = next((z for z in zones if z["id"] == "food-court"), None)
    stage = next((z for z in zones if z["id"] == "stage"), None)

    gate_to_food = max(1, int(round((gate["outgoing"] if gate else 8) * 0.72)))
    food_to_gate = max(1, int(round((gate["incoming"] if gate else 5) * 0.35)))
    food_to_stage = max(1, int(round((stage["incoming"] if stage else 9) * 0.68)))
    stage_to_food = max(1, int(round((stage["outgoing"] if stage else 6) * 0.62)))
    gate_in = gate["incoming"] if gate else 10
    gate_out = max(1, int(round((gate["outgoing"] if gate else 6) * 0.28)))

    flows = [
        {
            "id": "entry-to-gate",
            "from": "external",
            "to": "main-gate",
            "label": "Campus Entry",
            "rate": gate_in,
            "trend": gate["incoming_trend"] if gate else "stable",
        },
        {
            "id": "gate-to-food",
            "from": "main-gate",
            "to": "food-court",
            "label": "Gate → Food Court",
            "rate": max(gate_to_food, (food["incoming"] if food else 8) - stage_to_food),
            "trend": food["incoming_trend"] if food else "stable",
        },
        {
            "id": "food-to-gate",
            "from": "food-court",
            "to": "main-gate",
            "label": "Food Court → Gate",
            "rate": food_to_gate,
            "trend": "stable",
        },
        {
            "id": "food-to-stage",
            "from": "food-court",
            "to": "stage",
            "label": "Food Court → Stage",
            "rate": food_to_stage,
            "trend": stage["incoming_trend"] if stage else "stable",
        },
        {
            "id": "stage-to-food",
            "from": "stage",
            "to": "food-court",
            "label": "Stage → Food Court",
            "rate": stage_to_food,
            "trend": stage["outgoing_trend"] if stage else "stable",
        },
        {
            "id": "gate-to-exit",
            "from": "main-gate",
            "to": "external",
            "label": "Exit Flow",
            "rate": gate_out,
            "trend": "stable",
        },
    ]

    alerts = [
        {
            "zone_id": z["id"],
            "zone_name": z["name"],
            "severity": "review",
            "title": "Potential Congestion – Review This Zone",
            "estimated_count": z["estimated_count"],
            "incoming": z["incoming"],
            "outgoing": z["outgoing"],
            "net_flow": z["net_flow"],
            "consecutive_both_rising": z["consecutive_both_rising"],
            "required_consecutive_windows": z["required_consecutive_windows"],
            "evidence": z["evidence"],
        }
        for z in sorted(flagged_zones, key=lambda x: x["utilization_pct"], reverse=True)
    ]

    stats = {
        "total_estimated_people": total_people,
        "total_people_delta": round(overall_delta, 1),
        "active_zones": active_zones,
        "zones_to_review": len(flagged_zones),
        "zones_watching": len(watch_zones),
        "overall_density_trend": overall_trend,
        "avg_utilization_pct": round(
            sum(z["utilization_pct"] for z in zones) / max(1, len(zones)), 1
        ),
        "total_incoming": sum(z["incoming"] for z in zones),
        "total_outgoing": sum(z["outgoing"] for z in zones),
        "flows": flows,
    }

    return stats, time_series, alerts
