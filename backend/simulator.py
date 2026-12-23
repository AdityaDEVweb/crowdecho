"""
CrowdEcho Synthetic Demo Data Generator
---------------------------------------
Produces realistic, deterministic-feeling crowd flow data for a simulated
college fest with three zones: Main Gate, Food Court, and Stage.

Scenario design:
- Ticks 0..5: Calm baseline across all zones.
- Ticks 6..13: Lunch/intermission surge — Food Court's estimated count and
  incoming movement steadily increase across consecutive windows so
  CrowdEcho transparently flags "Potential Congestion – Review This Zone".
- Ticks 14..19: Peak holding / high review state.
- Ticks 20..27: Gradual easing as attendees migrate toward Stage.
- Ticks 28+: Gentle wave cycle so live mode remains visually dynamic.
"""

from __future__ import annotations

import math
import random
import threading
import time
from datetime import datetime, timedelta
from typing import Any, Dict, List

from analytics import ZONE_DEFINITIONS


def _clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def _generate_anonymous_dots(
    zone_bounds: Dict[str, float],
    count: int,
    seed: int,
) -> List[Dict[str, float]]:
    """
    Generate anonymous normalized dot positions inside a zone for the
    interactive SVG venue map. No IDs or individual tracking persist.
    """
    rng = random.Random(seed)
    dots: List[Dict[str, float]] = []
    # Cap rendered dots for visual clarity while still reflecting relative density
    render_count = min(max(4, count // 2), 48)
    pad_x = zone_bounds["w"] * 0.1
    pad_y = zone_bounds["h"] * 0.14
    for _ in range(render_count):
        # Slight Gaussian-like cluster near the center
        rx = _clamp(rng.gauss(0.5, 0.24), 0.05, 0.95)
        ry = _clamp(rng.gauss(0.52, 0.23), 0.08, 0.92)
        x = zone_bounds["x"] + pad_x + rx * (zone_bounds["w"] - 2 * pad_x)
        y = zone_bounds["y"] + pad_y + ry * (zone_bounds["h"] - 2 * pad_y)
        dots.append({"x": round(x, 4), "y": round(y, 4)})
    return dots


class FestSimulator:
    def __init__(self, initial_tick: int = 12) -> None:
        self._lock = threading.Lock()
        self.session_id = f"demo-{int(time.time())}"
        self.base_time = datetime.now().replace(second=0, microsecond=0) - timedelta(minutes=24)
        self.tick = 0
        self.history: Dict[str, List[Dict[str, Any]]] = {z["id"]: [] for z in ZONE_DEFINITIONS}
        self._rng = random.Random(42)
        self._reset_locked(target_tick=initial_tick)

    def _compute_sample(self, zone_id: str, t: int) -> Dict[str, Any]:
        # Repeat gently after tick 36 so long-running hackathon booths stay lively
        phase = t % 36
        noise = math.sin(t * 1.7 + len(zone_id)) * 1.1

        if zone_id == "main-gate":
            # Steady entry stream with moderate waves
            if phase < 10:
                count = 34 + phase * 1.2 + noise
                inc = 12 + phase * 0.35
                out = 8 + math.sin(phase * 0.6) * 1.5
            elif phase < 20:
                count = 46 - (phase - 10) * 0.8 + noise
                inc = 13 - (phase - 10) * 0.25
                out = 10 + math.cos(phase * 0.5) * 1.2
            else:
                count = 38 + math.sin((phase - 20) * 0.4) * 5 + noise
                inc = 10 + math.sin(phase * 0.4) * 2
                out = 9 + math.cos(phase * 0.3) * 1.8

        elif zone_id == "food-court":
            # Signature CrowdEcho scenario: sharp multi-window surge
            if phase <= 5:
                count = 26 + phase * 0.9 + noise * 0.6
                inc = 7.5 + phase * 0.25
                out = 7.0 + math.sin(phase * 0.4) * 0.6
            elif phase <= 14:
                step = phase - 5
                # Strongly monotonic rise in BOTH rolling count and rolling incoming flow
                count = 31 + step * 6.4 + math.sin(t * 0.9) * 0.5
                inc = 9.0 + step * 2.45
                out = 7.5 + step * 0.35
            elif phase <= 21:
                step = phase - 14
                count = 88 + math.sin(step * 0.8) * 3.0
                inc = 29.0 - step * 0.9
                out = 15.0 + step * 1.5
            elif phase <= 29:
                step = phase - 21
                count = 84 - step * 5.2 + noise * 0.5
                inc = 21.0 - step * 1.6
                out = 24.0 - step * 0.9
            else:
                step = phase - 29
                count = 42 - step * 2.0 + math.sin(step) * 1.2
                inc = 9.5 + math.sin(step) * 0.8
                out = 11.5 - step * 0.4

        else:  # stage
            if phase < 12:
                count = 68 + math.sin(phase * 0.5) * 4 + noise
                inc = 11 + math.sin(phase * 0.4) * 1.8
                out = 10 + math.cos(phase * 0.4) * 1.5
            elif phase < 22:
                step = phase - 12
                count = 72 + step * 3.2 + noise
                inc = 15 + step * 1.1
                out = 11 + step * 0.4
            else:
                step = phase - 22
                count = 104 - step * 1.8 + math.sin(step * 0.6) * 4
                inc = 14 - step * 0.3
                out = 13 + math.sin(step * 0.5) * 2.0

        ts = self.base_time + timedelta(seconds=t * 30)
        return {
            "tick": t,
            "label": ts.strftime("%H:%M:%S") if t % 2 == 1 else ts.strftime("%H:%M"),
            "timestamp": ts.isoformat(),
            "count": int(round(_clamp(count, 5, 195))),
            "incoming": int(round(_clamp(inc, 1, 55))),
            "outgoing": int(round(_clamp(out, 1, 50))),
        }

    def _reset_locked(self, target_tick: int = 0) -> None:
        self.session_id = f"demo-{int(time.time())}"
        self.base_time = datetime.now().replace(second=0, microsecond=0) - timedelta(
            seconds=max(0, target_tick) * 30
        )
        self.history = {z["id"]: [] for z in ZONE_DEFINITIONS}
        self.tick = 0
        for t in range(target_tick + 1):
            for z in ZONE_DEFINITIONS:
                self.history[z["id"]].append(self._compute_sample(z["id"], t))
            self.tick = t

    def reset(self, target_tick: int = 0) -> Dict[str, Any]:
        with self._lock:
            self._reset_locked(target_tick=target_tick)
            return self._snapshot_locked()

    def set_scenario(self, stage: str) -> Dict[str, Any]:
        """Jump to a curated hackathon demo moment."""
        mapping = {
            "baseline": 4,   # all zones stable
            "buildup": 7,    # food court rising (watch / approaching flag)
            "flagged": 13,   # food court clearly flagged for review
            "easing": 26,    # crowd dispersing to stage
        }
        target = mapping.get(stage, 13)
        with self._lock:
            self._reset_locked(target_tick=target)
            return self._snapshot_locked()

    def advance(self, steps: int = 1, max_history: int = 60) -> Dict[str, Any]:
        with self._lock:
            for _ in range(max(1, steps)):
                self.tick += 1
                for z in ZONE_DEFINITIONS:
                    self.history[z["id"]].append(self._compute_sample(z["id"], self.tick))
                    if len(self.history[z["id"]]) > max_history:
                        self.history[z["id"]] = self.history[z["id"]][-max_history:]
            return self._snapshot_locked()

    def get_snapshot(self) -> Dict[str, Any]:
        with self._lock:
            return self._snapshot_locked()

    def _snapshot_locked(self) -> Dict[str, Any]:
        dots_by_zone: Dict[str, List[Dict[str, float]]] = {}
        for z in ZONE_DEFINITIONS:
            zid = z["id"]
            latest_count = self.history[zid][-1]["count"] if self.history[zid] else 10
            dots_by_zone[zid] = _generate_anonymous_dots(
                z["bounds"], latest_count, seed=self.tick * 97 + hash(zid) % 1000
            )
        return {
            "session_id": self.session_id,
            "tick": self.tick,
            "history": {k: list(v) for k, v in self.history.items()},
            "dots": dots_by_zone,
            "data_source": "simulated",
        }
