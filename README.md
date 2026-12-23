# CrowdEcho — AI-Powered Crowd Flow Analytics MVP

CrowdEcho is a **privacy-conscious crowd movement analytics prototype** built for college hackathon demonstration. It estimates aggregate people counts per venue zone, visualizes spatial movement flows, tracks rolling-window density trends, and transparently explains why a zone is flagged for human review.

> **Important Disclaimer:** CrowdEcho is an **educational prototype**, NOT a certified crowd safety or emergency prediction system. Congestion rules are configurable demo heuristics, not validated safety thresholds. No face recognition, biometric templates, or individual identity tracking are used.

---

## Features

- **Premium Dark SaaS Dashboard:** React + Vite + Tailwind CSS + Recharts + Lucide React with electric blue/cyan glassmorphism styling and smooth animations.
- **Interactive SVG Venue Map:** Simulated college fest layout (**Main Gate**, **Food Court**, **Stage**) with animated anonymous dots, aggregate directional flow arrows, live counts, status badges, and one-click hackathon scenario jumps (`Baseline`, `Buildup`, `Flagged`, `Easing`).
- **Transparent Congestion Analysis:** Flags a zone with **`Potential Congestion – Review This Zone`** when both rolling estimated count and rolling incoming flow increase for configurable consecutive windows, displaying window-by-window numeric evidence.
- **Live Analytics Suite:** Four synchronized Recharts visualizations:
  1. Crowd density over time
  2. Zone-wise population comparison
  3. Incoming vs outgoing movement
  4. Historical density trend with rolling mean
- **Video Upload & CV Detection Pipeline:** Upload sample MP4 footage, preview in browser, sample frames with **OpenCV**, run **pretrained YOLOv8n** person detection (`class 0` only), or gracefully fall back to **OpenCV HOG** / **clearly labeled simulated data**.
- **Video Replay Interface:** Synchronized video playback (or synthetic overhead canvas when raw MP4 is absent), toggleable anonymous detection boxes, zone boundaries, timeline scrubber, and synchronized movement trend chart.
- **Reports & Audit Trail:** SQLite-backed session logs, CSV & JSON report exports, and immediate raw-footage deletion controls.
- **Configurable Settings:** Live-tunable rolling window size, consecutive trigger windows, trend thresholds, simulation speed, and privacy retention defaults.

---

## Project Structure

```text
crowd annalist/
├── backend/
│   ├── app.py              # Flask REST API + Range video streaming
│   ├── analytics.py        # Rolling-window calculations & explainable rules
│   ├── simulator.py        # Synthetic college fest scenario generator
│   ├── detector.py         # OpenCV + YOLOv8 pipeline with graceful fallback
│   ├── storage.py          # SQLite persistence (aggregate data only)
│   └── requirements.txt    # Python dependencies
├── frontend/
│   ├── src/
│   │   ├── api/client.js
│   │   ├── components/     # Sidebar, TopHeader, VenueMap, ZoneCards, CongestionPanel, Charts, VideoReplay, Reports, Settings
│   │   ├── App.jsx
│   │   └── index.css
│   ├── vite.config.js      # Proxies /api -> http://127.0.0.1:5001
│   └── package.json
└── README.md
```

---

## Quick Start

### 1. Start the Backend (Flask API on port `5001`)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

> **Note:** `opencv-python-headless` and `ultralytics` are optional for Demo Mode. If your Python version or environment lacks wheels for `ultralytics` or `opencv-python-headless`, install the core API first:
> ```bash
> pip install flask flask-cors numpy
> ```
> CrowdEcho will automatically start in clearly labeled **Simulated Fallback Mode** while keeping every dashboard feature, upload flow, and replay timeline working.

### 2. Start the Frontend (React + Vite on port `5173`)

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

---

## REST API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service status, CV/YOLO capabilities, privacy guarantee |
| `GET` | `/api/dashboard` | Complete dashboard snapshot (stats, zones, charts, alerts, session) |
| `GET` | `/api/zones` | Per-zone estimates, rolling metrics, and inter-zone flows |
| `POST` | `/api/upload` | Validate & store a sample MP4 video (`multipart/form-data`, field `video`) |
| `POST` | `/api/process` | Sample frames via OpenCV/YOLO (or simulated fallback) and compute replay |
| `GET` | `/api/analytics` | Time-series history, optional `?zone=` & `?window=` filters, recent events |
| `GET` | `/api/session` | Active mode, data source, processing state, privacy policy, uploaded clips |
| `POST` | `/api/simulation/tick` | Advance synthetic demo simulation |
| `POST` | `/api/simulation/reset` | Reset simulation back to calm baseline |
| `POST` | `/api/simulation/scenario` | Jump to `baseline`, `buildup`, `flagged`, or `easing` |
| `GET` | `/api/video/<upload_id>` | HTTP Range-enabled MP4 stream |
| `GET` | `/api/video/<upload_id>/replay` | Frame-level anonymous detection overlays & zone counts |
| `DELETE` | `/api/uploads/<upload_id>` | Immediately delete raw uploaded footage (privacy control) |
| `GET/PUT` | `/api/settings` | Read or update transparent demo rule parameters |
| `GET` | `/api/reports` | Export session report (`?format=json` or `?format=csv`) |

---

## Hackathon Demo Script (2 Minutes)

1. **Instant Impact (Overview):** Load `http://localhost:5173`. Show **Food Court** actively flagged with **`Potential Congestion – Review This Zone`** and point out the window-by-window numeric evidence table.
2. **Explain the Story (Reset → Live):** Click **Reset** in the header to drop back to calm baseline. Watch **Food Court** climb steadily from *Stable* → *Watch* → *Review*, or click the **Scenario** pills (`Baseline` → `Buildup` → `Flagged` → `Easing`) on the SVG venue map.
3. **Interactive Transparency (Settings):** Open **Settings** and change **Consecutive Windows to Flag** from `3` to `5`, save, and return to Overview to prove the rule is transparent and configurable — not a black box.
4. **Video Upload & Replay:** Open **Video Replay**, load the **Built-in Demo Clip** (or upload a sample MP4), scrub the timeline, and toggle anonymous detection boxes and zone boundaries.
5. **Privacy & Export (Reports):** Open **Reports**, show the audit log of review triggers, export CSV/JSON, and highlight that CrowdEcho stores **aggregate-only** metrics with zero face recognition or identity tracking.
