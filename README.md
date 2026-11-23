# Swimmer Monitoring System

> **A Full-Stack, IoT-Enabled Aquatic Kinematics & Biomechanical Intelligence Platform**  
> Real-time bilateral IMU telemetry, edge synchronization, server-side kinematics detection, ONNX-accelerated machine learning stroke classification, automated Gemini AI biomechanical coaching, and interactive sports analytics.

---

## 1. System Overview

The **Swimmer Monitoring System** is an end-to-end IoT, Machine Learning, and web analytics platform designed to capture and analyze competitive swimming performance in real time.

```
[ ESP8266 Left Wrist IMU  ] (50 Hz) ---\
                                       +--> [ Mosquitto MQTT ] --> [ Node.js Ingestion Engine ]
[ ESP8266 Right Wrist IMU ] (50 Hz) ---/         (1883)                   |
                                                                         +--> [ Telemetry Batcher -> MongoDB ]
                                                                         +--> [ Quality Tracker (Hz, Jitter) ]
                                                                         +--> [ Kinematics Engine (Cycles, Turns, Laps) ]
                                                                         +--> [ Python ONNX Worker (Stroke Classifier) ]
                                                                         |
                                                                         +--> [ Socket.IO Broadcast ]
                                                                                    |
                                                                                    v
                                                                   [ React 19 / Vite Dashboard ]
                                                                   - Live IMU & Symmetry Waveforms
                                                                   - Swimming Intelligence & Cadence
                                                                   - Session Manager & Labeling
                                                                   - Gemini Biomechanical Review
                                                                   - Gamification & Progression
```

### Core Capabilities
- **Bilateral IMU Ingestion (100 Hz aggregate):** Dual MPU6050 6-DOF sensor nodes transmitting 3-axis accelerometer and gyroscope streams over MQTT.
- **Robustness & Backpressure Control:** Zod schema validation with `.passthrough()` contract preservation, 500 ms `insertMany` batching, and circular memory queue protection.
- **Real-Time Machine Learning:** 42-dimensional biomechanical feature extractor with 5 Hz Butterworth low-pass filtering and an exported ONNX Random Forest model executing in **22.11 µs** per window.
- **Kinematics & Event Detection:** Server-side stroke peak detection (550 ms refractory period), rotational turn candidate detection (9s lockout), lap tracking, and hybrid estimated distance.
- **Gemini AI Coaching with Offline Fallback:** AI-driven sports biomechanics coaching providing pacing, symmetry, and technical drill prescriptions with a deterministic empirical fallback engine.
- **Data-Driven Gamification:** Telemetry-backed XP progression curves, personal records (PRs), and 6 automated milestone achievement badges.
- **Ground-Truth Labeled Data Collection:** Interactive timeline segment tagger exporting synchronized sensor datasets for machine learning research.

---

## 2. Protected Data Contracts

The backend enforces strict backward compatibility for hardware integration contracts:

| Stream | Topic | Rate | Description |
|:---|:---|:---|:---|
| **Swimmer 1 (Physio)** | `swimmer/1/data` | 1 Hz | HR, SpO2, breathing rate, velocity, distance, laps, stroke type |
| **Swimmer 2 Left IMU** | `swimmer/2/left/imu` | 50 Hz | Wrist IMU ($a_x, a_y, a_z, g_x, g_y, g_z$), seq, timestamp |
| **Swimmer 2 Right IMU** | `swimmer/2/right/imu` | 50 Hz | Wrist IMU ($a_x, a_y, a_z, g_x, g_y, g_z$), seq, timestamp |
| **Swimmer 2 Processed** | `swimmer/2/processed` | 50 Hz | Edge-synchronized bilateral magnitude, symmetry ratios |

### Additive Real-Time Socket.IO Events
- `swimmer:data`: Primary telemetry stream broadcast.
- `swimmer:quality`: Periodic 1 Hz stream health diagnostics (packet rate, gaps, duplicates, jitter).
- `swimmer:prediction`: Real-time stroke classification (`freestyle`, `breaststroke`, `backstroke`, `butterfly`, `rest`, `turn`) with model confidence.
- `swimmer:event`: Discrete kinematic events (`stroke`, `turn_candidate`, `lap_completed`).
- `gamification:updated`: Live XP award and badge notifications.

---

## 3. Machine Learning Architecture

```
Dual 50 Hz IMU Stream -> 128-Sample Circular Buffer -> Butterworth LPF (5 Hz)
  -> 42 Biomechanical Features -> ONNX Random Forest -> 3-Window Temporal Voting
  -> Stroke Prediction & Cadence (SPM)
```

- **Feature Space:** 32 per-side statistical metrics (mean, std, peak-to-peak amplitude across $a_x, a_y, a_z, g_z$) + 10 bilateral metrics (zero-lag normalized cross-correlation, symmetry ratios, FFT spectral energy).
- **Inference Latency:** **22.11 µs** (0.022 ms) per window evaluated with ONNX Runtime.
- **IPC Protocol:** Standard I/O (stdin/stdout) JSON streaming between Node.js and Python worker (<0.8 ms roundtrip, <0.2% CPU overhead).

---

## 4. REST API Reference Summary

| Method | Endpoint | Description |
|:---|:---|:---|
| `GET` | `/api/health` | Comprehensive database, MQTT, and ingestion queue status |
| `GET` | `/api/swimmers` | List swimmers with live connection state and quality scores |
| `GET` | `/api/swimmers/:id/latest` | Retrieve latest telemetry packet per data stream |
| `GET` | `/api/swimmers/:id/history` | Query historical telemetry with time and downsampling filters |
| `GET` | `/api/swimmers/:id/quality` | Stream reliability metrics (Hz, sequence gaps, duplicates) |
| `GET` | `/api/swimmers/:id/prediction` | Real-time ML stroke classification and buffer status |
| `GET` | `/api/swimmers/:id/kinematics` | Live stroke count, cadence (SPM), turns, and distance |
| `POST`| `/api/swimmers/:id/kinematics/reset` | Reset kinematics counters for a new workout |
| `GET` | `/api/swimmers/:id/export` | Export raw telemetry as CSV or JSON |
| `GET` | `/api/sessions` | List recorded workouts with summary metrics |
| `POST`| `/api/sessions/start` | Start a new recorded training session |
| `POST`| `/api/sessions/:id/stop` | Finalize session, calculate metrics, and award XP |
| `POST`| `/api/sessions/:id/labels` | Add ground-truth stroke segment label |
| `GET` | `/api/sessions/:id/export-dataset` | Export synchronized ML training dataset |
| `POST`| `/api/sessions/:id/ai-analysis` | Generate or retrieve Gemini biomechanics report |
| `GET` | `/api/gamification/:swimmerId` | Athlete level, total XP, PRs, and unlocked badges |
| `POST`| `/api/gamification/:swimmerId/recalculate` | Recompute profile metrics from completed sessions |

*For complete payload schemas and request options, see [docs/API.md](docs/API.md).*

---

## 5. Quickstart Guide

### 5.1 Prerequisites
- **Node.js:** v20+ (Tested on v24.15.0)
- **Python:** 3.10+ (Tested on 3.12.7)
- **MongoDB:** Community Server running locally on `127.0.0.1:27017`
- **Mosquitto MQTT:** Broker running on port `1883`

### 5.2 Environment Setup
1. **Backend Environment:**
   ```bash
   cp backend/.env.example backend/.env
   # Edit backend/.env with your MongoDB URI, MQTT credentials, and optional GEMINI_API_KEY
   ```
2. **Frontend Environment:**
   ```bash
   cp frontend/.env.example frontend/.env
   # Defaults to VITE_API_URL=http://localhost:3000
   ```
3. **Python ML Dependencies:**
   ```bash
   pip install -r ml/requirements.txt
   ```

### 5.3 Starting the System
1. **Start Local MQTT Broker (Zero-Config Development):**
   ```powershell
   node tools/broker/broker.js
   # or
   npm --prefix backend run broker
   ```
2. **Start Backend Ingestion Engine:**
   ```powershell
   cd backend
   npm run dev    # Starts server on port 3000 and launches Python ONNX worker
   ```
3. **Start Frontend Web Dashboard:**
   ```powershell
   cd frontend
   npm run dev    # Starts Vite dev server on http://localhost:5173
   ```
4. **Development Replay Tool (Hardware Substitute):**
   ```powershell
   # Stream synthetic 50 Hz dual-IMU telemetry for 60 seconds
   node tools/replay/replay.js --duration 60 --rate 50
   ```

---

## 6. Verification & Test Suites

The codebase includes comprehensive test suites across backend, ML, and frontend modules:

```powershell
# 1. Run Backend Integration & Unit Tests (45 passing tests)
npm --prefix backend test

# 2. Run Python Machine Learning Pipeline Tests (5 passing tests)
python -m unittest ml/test/test_ml_pipeline.py

# 3. Run Frontend Typecheck, Lint, and Production Build
npm --prefix frontend run lint
npm --prefix frontend run build
```

---

## 7. Repository Layout

```
Swimmer_Monitoring_System/
├── backend/                  # Node.js Express server & ingestion services
│   ├── src/
│   │   ├── config/           # Database and MQTT configuration
│   │   ├── controllers/      # REST API route handlers
│   │   ├── models/           # Mongoose schemas (SwimmerData, Session, GamificationProfile)
│   │   ├── routes/           # Express router definitions
│   │   ├── services/         # MQTT, Batcher, Quality, Inference, Kinematics, Gemini, Gamification
│   │   └── utils/            # Zod data normalizer & validation
│   └── test/                 # Native Node.js test suites (45 tests)
├── frontend/                 # React 19 + TypeScript + Vite dashboard
│   ├── src/
│   │   ├── components/       # Layout, Navigation, TimelineAnnotator, Modals
│   │   ├── hooks/            # useTelemetry (8 Hz throttled buffer)
│   │   ├── pages/            # Overview, Swimmers, Analytics, Sessions, Intelligence, AI, Gamification
│   │   ├── services/         # Axios API client, Socket.IO singleton
│   │   └── types/            # TypeScript contracts & data definitions
│   └── dist/                 # Production build bundle
├── ml/                       # Python Machine Learning & ONNX Pipeline
│   ├── src/                  # Synthetic generator, preprocessing, dataset, training, inference worker
│   ├── models/               # Random Forest Joblib & ONNX models, metadata JSON
│   └── test/                 # Python unit tests
├── tools/
│   └── replay/               # Dev replay tool with loss, jitter, and rate simulation
├── docs/                     # Technical documentation & audits
│   ├── ARCHITECTURE.md       # End-to-end architecture & dataflow diagrams
│   ├── DATA_CONTRACTS.md     # Frozen MQTT & Socket.IO payload specifications
│   ├── HARDWARE_RECOMMENDATIONS.md # Recommendations for next-gen firmware & edge
│   ├── ML_REPORT.md          # Machine learning model benchmarks & validation
│   ├── API.md                # Comprehensive REST & WebSocket API specification
│   └── RUNBOOK.md            # Deployment, configuration, and troubleshooting guide
├── firmware/                 # Reference ESP8266 Arduino sketches (sanitized)
└── edge_rpi/                 # Reference Raspberry Pi Python synchronization scripts
```

---

## 8. License & Academic Context

Developed as a B.Tech Capstone Project in IoT, Embedded Systems, Machine Learning, and Full-Stack Sports Analytics. All experimental metrics and estimated indicators are labeled in accordance with research integrity standards.
