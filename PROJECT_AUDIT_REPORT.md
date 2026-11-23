# Comprehensive Technical Audit Report: Swimmer Monitoring System

**Audit Date:** November 24, 2026  
**Auditor:** Senior Full-Stack / IoT / ML Systems Engineer (Read-Only Workspace Audit)  
**Workspace Root:** `C:\Users\hp\Swimmer_Monitoring_System`

---

## 1. Executive Summary

The "Swimmer Monitoring System" in this workspace is an incomplete early-stage IoT telemetry prototype consisting solely of a lightweight Node.js/Express backend service and a single-file React/Vite dashboard. Firmware sketches (ESP32-C6 / MPU6050 / MAX30102), Raspberry Pi edge synchronization scripts, and machine learning models or training pipelines are completely absent from this repository. The backend implements MQTT subscription on four topics and broadcasts incoming packets directly to clients over Socket.IO while attempting unbatched MongoDB persistence. In the frontend, the UI is packed into a monolithic 1,223-line `App.tsx` file that fails TypeScript compilation due to a trailing syntax error (`x` at line 1223) and unused declarations. Gamification and session history are static non-functional UI mockups; Gemini AI integration is non-existent beyond an unused npm package and an environment variable; and stroke/turn detection consists of naive client-side heuristics running inside React state. The workspace is not initialized as a git repository, leaving credentials uncommitted but vulnerable.

---

## 2. Actual Architecture

### Verified Architecture Overview
The system as verified in the workspace consists of only two tiers:
1. **Node.js/Express Backend** (`backend/`): Connects to an external MQTT broker (expected on a Raspberry Pi or LAN), subscribes to 4 topics, writes raw JSON messages to MongoDB via Mongoose, and immediately re-emits them via Socket.IO roomless broadcast (`io.emit("swimmer:data")`).
2. **React/Vite Frontend** (`frontend/`): Single-page React application that establishes a WebSocket connection to the backend, stores up to 1,200 telemetry points in memory, and renders Recharts visualizations and metric cards.

```
       [External Hardware / Edge]
   (ESP32-C6 / Dual MPU6050 / Pi)  <-- [ABSENT FROM THIS WORKSPACE]
                 │
                 │ MQTT (TCP 1883)
                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                      BACKEND (Node.js)                         │
│  src/server.js                                                  │
│    ├── Express HTTP server (GET /, GET /api/health)             │
│    ├── src/config/database.js  ──> MongoDB (SwimmerData)        │
│    ├── src/config/mqtt.js      ──> MQTT Client                  │
│    └── src/services/mqttService.js                              │
│          ├── Subscribes: swimmer/1/data, swimmer/2/left/imu,    │
│          │               swimmer/2/right/imu, swimmer/2/processed│
│          ├── Writes to MongoDB: SwimmerData.create()            │
│          └── Emits via Socket.IO: io.emit("swimmer:data")       │
│                                                                 │
│  * Empty / Stubs: swimmerRoutes.js (0 B),                       │
│    swimmerController.js (0 B), socketService.js (0 B),          │
│    dataNormalizer.js (0 B), Session.js (orphan model)           │
└────────────────────────────────┬────────────────────────────────┘
                                 │
                                 │ Socket.IO ("swimmer:data")
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                     FRONTEND (React + Vite)                     │
│  src/services/socket.ts ──> Socket.IO Client                    │
│  src/App.tsx (Monolithic 1,223 lines)                           │
│    ├── In-Memory State: swimmer1History, swimmer2History,       │
│    │                    rawLeftHistory, rawRightHistory         │
│    ├── Heuristic Detectors (in useEffect callback):             │
│    │     - Accel peak detection (refractory 450ms) -> Stroke    │
│    │     - Gyro burst threshold (>= 180 dps) -> Turn Candidate │
│    ├── Views: Overview, Swimmers, Analytics, Settings           │
│    └── Mock/Static Views: Session History, Gamification         │
│                                                                 │
│  * Status: Broken build (syntax error 'x' at line 1223)         │
│  * No REST calls (axios unused, 0 fetch calls)                  │
│  * Volatile state (resets to 0 on browser reload)               │
└─────────────────────────────────────────────────────────────────┘
```

### Deviations from Historical Architecture
| Component / Layer | Historically Discussed Architecture | Actual Verified State |
| :--- | :--- | :--- |
| **Firmware** | ESP8266, MPU6050, MAX30102, ECG, STEVAL-WESU1 sketches | **Absent**. Zero C/C++/Arduino sketches in workspace. |
| **Raspberry Pi Edge** | Python bridge/processing scripts for bilateral pairing & synchronization | **Absent**. Zero Python scripts in workspace. |
| **Edge-to-Cloud Bridge**| Raspberry Pi MQTT forwarder/processor | External dependency. Code does not reside in workspace. |
| **Backend REST API** | Express controllers and routes for swimmer data and history | **Empty stubs**. `swimmerRoutes.js` and `swimmerController.js` are 0-byte files. Only `/` and `/api/health` exist. |
| **Database Persistence**| Full relational/document storage of sessions, laps, and telemetry | **Partial & unindexed**. Only raw `SwimmerData` is inserted. `Session.js` is never imported. Telemetry is unlinked to sessions. |
| **Frontend Structure** | Multi-component, routed application with state store | **Monolithic**. Entire UI, state, and heuristics are packed into `frontend/src/App.tsx`. No router. |
| **AI Integration** | Gemini API integration for performance analysis | **Absent**. `@google/genai` is in `package.json`, but zero lines of code reference it. |
| **AI Performance Page**| Dedicated dashboard page for AI analytics | **Absent**. Not present in navigation or code. |
| **Data Flow** | Bidirectional REST + WebSockets | **Unidirectional Socket.IO only**. Frontend makes zero HTTP requests. |

---

## 3. Folder Structure

Complete workspace directory tree (excluding `node_modules`):

```
C:\Users\hp\Swimmer_Monitoring_System
├── backend
│   ├── .env                               # Active environment variables (contains credentials)
│   ├── package.json                       # Express, Mongoose, MQTT, Socket.IO, @google/genai
│   ├── package-lock.json
│   └── src
│       ├── config
│       │   ├── database.js                # Mongoose connection logic
│       │   └── mqtt.js                    # MQTT client connection factory
│       ├── controllers
│       │   └── swimmerController.js       # EMPTY (0 bytes)
│       ├── models
│       │   ├── Session.js                 # Mongoose Session schema (orphan, never imported)
│       │   └── SwimmerData.js             # Mongoose raw telemetry schema
│       ├── routes
│       │   └── swimmerRoutes.js           # EMPTY (0 bytes)
│       ├── services
│       │   ├── mqttService.js             # MQTT subscription & Socket.IO emitter
│       │   └── socketService.js           # EMPTY (0 bytes)
│       ├── utils
│       │   └── dataNormalizer.js          # EMPTY (0 bytes)
│       └── server.js                      # Main entrypoint, Express app, HTTP & Socket.IO setup
└── frontend
    ├── .env                               # Frontend environment variables (VITE_API_URL)
    ├── eslint.config.js                   # ESLint configuration
    ├── index.html                         # HTML entrypoint
    ├── package.json                       # React 19, Vite, Tailwind v4, Recharts, Socket.IO
    ├── package-lock.json
    ├── README.md                          # Default Vite template README
    ├── tsconfig.app.json                  # App TypeScript config (noEmit: true)
    ├── tsconfig.json                      # Solution tsconfig
    ├── tsconfig.node.json                 # Node TypeScript config
    ├── vite.config.ts                     # Vite build configuration (React & Tailwind plugins)
    ├── public
    │   ├── favicon.svg
    │   └── icons.svg
    └── src
        ├── assets
        │   ├── hero.png
        │   ├── react.svg
        │   └── vite.svg
        ├── services
        │   └── socket.ts                  # Socket.IO client initialization
        ├── types
        │   └── telemetry.ts               # TypeScript interfaces (Swimmer1Data, Swimmer2IMUData, etc.)
        ├── App.css                        # Design token overrides (!important rules)
        ├── App.tsx                        # Monolithic 1,223-line UI, state, charts & heuristics
        ├── index.css                      # Tailwind import and CSS root variables
        └── main.tsx                       # React DOM root entrypoint
```

---

## 4. Current Technology Stack (with Versions)

### System Environment
- **Operating System:** Windows 11 (NT 10.0)
- **Node.js Runtime:** `v24.15.0`
- **npm Package Manager:** `11.12.1`
- **Python Runtime:** `3.12.5` (system level; no Python files or venv exist in workspace)
- **Git Version Control:** **Not Initialized** (`fatal: not a git repository`)

### Backend (`backend/package.json`)
- **Runtime:** Node.js (CommonJS, `"type": "commonjs"`)
- **Web Framework:** `express`: `^5.3.0`
- **Database ODM:** `mongoose`: `^9.12.3`
- **Messaging / MQTT:** `mqtt`: `^5.16.1`
- **WebSocket:** `socket.io`: `^4.8.4`
- **Environment:** `dotenv`: `^18.0.10`
- **HTTP Middleware:** `cors`: `^2.8.6`
- **AI SDK:** `@google/genai`: `^3.6.1` (*Unused dependency — zero code references*)
- **Dev Tools:** `nodemon`: `^3.1.14`

### Frontend (`frontend/package.json`)
- **Core Library:** `react`: `^19.3.1`, `react-dom`: `^19.3.1`
- **Build Tool:** `vite`: `^8.3.6`, `@vitejs/plugin-react`: `^6.1.2`
- **Styling:** `tailwindcss`: `^4.3.5`, `@tailwindcss/vite`: `^4.3.5`
- **Visualization:** `recharts`: `^3.11.0`
- **Iconography:** `lucide-react`: `^1.77.0`
- **Networking:** `socket.io-client`: `^4.8.4`, `axios`: `^1.21.1` (*axios is unused in source*)
- **Type Checking:** `typescript`: `~6.0.3`
- **Linter:** `eslint`: `^10.14.0`, `typescript-eslint`: `^8.72.1`, `eslint-plugin-react-hooks`: `^7.1.1`, `eslint-plugin-react-refresh`: `^0.5.7`

---

## 5. Feature Inventory

| Feature | Status Label | Evidence (File Paths & Lines) |
| :--- | :--- | :--- |
| **MQTT Client Ingestion** | Implemented but unverified | `backend/src/config/mqtt.js#L4-L22`, `backend/src/services/mqttService.js#L5-L27` |
| **MongoDB Telemetry Storage** | Implemented but unverified | `backend/src/models/SwimmerData.js#L4-L55`, `backend/src/services/mqttService.js#L64-L78` |
| **Socket.IO Event Broadcast** | Implemented but unverified | `backend/src/server.js#L14-L19`, `backend/src/services/mqttService.js#L81` |
| **Health Check Route** | Implemented but unverified | `backend/src/server.js#L34-L40` (`GET /api/health`) |
| **Session Model Schema** | Prototype / mock / static data | `backend/src/models/Session.js#L4-L49` (Orphan file, never imported) |
| **REST Data Endpoints** | Missing | `backend/src/routes/swimmerRoutes.js` (0 bytes), `backend/src/controllers/swimmerController.js` (0 bytes) |
| **Data Normalizer Service** | Missing | `backend/src/utils/dataNormalizer.js` (0 bytes) |
| **Backend Socket Service Module** | Missing | `backend/src/services/socketService.js` (0 bytes) |
| **Gemini AI Integration** | Missing | `backend/package.json#L16` (`@google/genai` present, 0 imports in backend/src) |
| **Frontend Socket Connection** | Implemented but unverified | `frontend/src/services/socket.ts#L4-L18`, `frontend/src/App.tsx#L357-L368` |
| **Overview Dashboard** | Partial | `frontend/src/App.tsx#L420-L569` |
| **Swimmers Page** | Partial | `frontend/src/App.tsx#L573-L718` |
| **Analytics Page** | Partial | `frontend/src/App.tsx#L720-L805` |
| **Raw IMU Table & Event Log** | Implemented but unverified | `frontend/src/App.tsx#L692-L716` |
| **Client Heuristic Stroke Detector** | Prototype / mock / static data | `frontend/src/App.tsx#L311-L327` |
| **Client Heuristic Turn Detector** | Prototype / mock / static data | `frontend/src/App.tsx#L329-L337` |
| **Distance-per-Stroke Calibration** | Partial | `frontend/src/App.tsx#L519-L522` |
| **Session History Page** | Prototype / mock / static data | `frontend/src/App.tsx#L807-L836` (Static placeholder card) |
| **Gamification Page** | Prototype / mock / static data | `frontend/src/App.tsx#L839-L938` (Hardcoded 0 XP, mock challenges/badges) |
| **Settings Page** | Partial | `frontend/src/App.tsx#L940-L1042` (Socket status dynamic; config text static) |
| **AI Performance Page** | Missing | Not present in `frontend/src/App.tsx` navigation or components |
| **Frontend Build / Compilation** | Broken | `frontend/src/App.tsx#L1223` (Syntax error `x`; fails `tsc -b` and `eslint .`) |
| **Edge Bilateral Pairing / Sync** | Missing | Absent from workspace. Zero edge Python scripts. |
| **Hardware Firmware** | Missing | Absent from workspace. Zero C/C++/INO files. |
| **ML Models & Training Pipeline**| Missing | Absent from workspace. Zero ML files, weights, or notebooks. |
| **Git Version Control & .gitignore**| Missing | No `.git` repository, no `.gitignore` file. |

---

## 6. Completed and Verified Features

*Strict Verification Standard:* Per read-only audit constraints, external servers, databases, and MQTT brokers were not contacted. Only static execution without external side effects was executed.

- **Non-mutating Backend Syntax:** Verified via `node --check` across all JavaScript files in `backend/src/`. All populated files (`server.js`, `database.js`, `mqtt.js`, `Session.js`, `SwimmerData.js`, `mqttService.js`) are syntactically valid CommonJS.
- **Frontend SVG Assets:** `public/favicon.svg`, `public/icons.svg`, `src/assets/hero.png`, `src/assets/react.svg`, `src/assets/vite.svg` are valid static assets.

*(Note: No end-to-end user-facing feature can be classified as "Completed and verified" because the frontend does not compile and external services cannot be contacted).*

---

## 7. Implemented but Unverified Features

1. **MQTT Telemetry Ingestion (`backend/src/services/mqttService.js#L12-L93`)**
   - Subscribes to `swimmer/1/data`, `swimmer/2/left/imu`, `swimmer/2/right/imu`, `swimmer/2/processed`.
   - Parses incoming JSON, assigns `swimmerId` and `dataType`, and writes to MongoDB.
   - *Reason Unverified:* Requires live MQTT broker and active sensor feeds.
2. **MongoDB Raw Telemetry Persistence (`backend/src/models/SwimmerData.js#L4-L55`)**
   - Defines Mongoose schema for mixed telemetry with compound index `{ swimmerId: 1, receivedAt: -1 }`.
   - *Reason Unverified:* Requires live MongoDB cluster.
3. **Socket.IO Real-Time Egress (`backend/src/services/mqttService.js#L81`)**
   - Dispatches `io.emit("swimmer:data", event)` to all connected WebSockets.
   - *Reason Unverified:* Requires end-to-end execution with active MQTT traffic.
4. **Health Check Endpoint (`backend/src/server.js#L34-L40`)**
   - Implements `GET /api/health` returning `{ success: true, server: "running", database: "connected" }`.
   - *Note:* Hardcodes `"database": "connected"` without verifying `mongoose.connection.readyState`.
5. **Raw IMU Table & Event Explorer (`frontend/src/App.tsx#L692-L716`)**
   - Contains table rendering logic for latest 20 readings and recent candidate detection events.
   - *Reason Unverified:* Blocked by frontend compilation failure.

---

## 8. Partial Features

1. **Overview Dashboard (`frontend/src/App.tsx#L420-L569`)**
   - *What is real:* Component structure connects to `swimmer1History` and `swimmer2History` Recharts components and metric displays.
   - *What is missing/faked:* Completely in-memory; history is wiped upon page refresh; build currently fails due to syntax error.
2. **Swimmers View (`frontend/src/App.tsx#L573-L718`)**
   - *What is real:* Renders separate cards for Athlete 01 and Athlete 02, tabular breakdown of 6-axis IMU readings.
   - *What is missing/faked:* Cannot add, edit, or configure swimmers. Athlete profiles are hardcoded.
3. **Analytics View (`frontend/src/App.tsx#L720-L805`)**
   - *What is real:* Renders synchronized Recharts line charts for HR, velocity, fatigue, and bilateral acceleration.
   - *What is missing/faked:* Feeds exclusively off volatile live session window (15 to 1,200 points). No ability to select past sessions or query historical ranges from MongoDB.
4. **Distance-per-Stroke Calibration (`frontend/src/App.tsx#L519-L522`)**
   - *What is real:* Interactive number input updates `strokeLengthCalibration` and recalculates velocity ($v = \text{cadence} \times \text{calibration} / 60$).
   - *What is missing/faked:* Stored only in local React component state; disappears on page navigation/reload.
5. **Settings View (`frontend/src/App.tsx#L940-L1042`)**
   - *What is real:* Displays live Socket.IO connection status (`connected`) and timestamp of last telemetry packet; "Reload dashboard" button calls `window.location.reload()`.
   - *What is missing/faked:* System configurations ("ESP32-C6 simulator", "Dual MPU6050", "1200 points") are hardcoded text strings.

---

## 9. Prototype / Mock / Static Data Features

1. **Gamification System (`frontend/src/App.tsx#L839-L938`)**
   - *Current state:* Pure static mockup. Renders "Pool Rookie", "Level 1", "0 XP earned", "0 / 500 XP", "Current streak: 0 days", "Challenges: 0 / 3", "Achievements: 0 earned", "Training points: 0".
   - *Code Evidence:* Hardcoded arrays at lines 873-878, 895-899, 915-922. The page explicitly renders a banner: *"Gamification prototype: XP, streaks, challenge completion, and badges are currently illustrative placeholders."*
   - *Persistence:* Zero database, API, or state persistence.
2. **Session History View (`frontend/src/App.tsx#L807-L836`)**
   - *Current state:* Static empty placeholder. Renders a card saying *"Session history is not connected yet. Your live telemetry is working. Completed session records... will appear here after session storage and history API integration."*
   - *Persistence:* Zero connection to MongoDB `Session` collection.
3. **Client-Side Heuristic Detection (`frontend/src/App.tsx#L311-L337`)**
   - *Current state:* Naive heuristic executed in frontend `useEffect`:
     - *Stroke candidate:* Checks if left acceleration magnitude exceeds recent rolling baseline + 0.07 g, is a local peak, and satisfies a 450 ms debounce (`L317-L318`).
     - *Turn candidate:* Checks if mean gyroscope magnitude $\ge 180 \text{ dps}$ with a 12,000 ms cooldown (`L331`).
   - *Flaw:* Resets to 0 whenever the browser refreshes. Not a verified DSP or ML model.
4. **Session Mongoose Model (`backend/src/models/Session.js`)**
   - Defines schema fields (`swimmerId`, `status`, `startedAt`, `endedAt`, `durationSeconds`, `totalDistance`, `totalLaps`, `averageHeartRate`), but is never imported or instantiated.

---

## 10. Missing Features

1. **Hardware Firmware:** No Arduino, ESP-IDF, or C/C++ firmware sketches for ESP32-C6, MPU6050, or MAX30102 exist anywhere in the repository.
2. **Raspberry Pi Edge Scripts:** No Python scripts for reading serial/I2C, pairing left/right IMU streams, calculating arrival deltas, or computing symmetry ratios exist in the repository.
3. **Machine Learning Pipeline:** Zero ML models (`.onnx`, `.tflite`, `.pkl`, `.pt`), zero training notebooks (`.ipynb`), zero inference scripts, and zero labeled training datasets.
4. **AI / Gemini API Integration:** Despite `@google/genai` being installed and `GEMINI_API_KEY` present in `backend/.env`, there are zero backend routes, controllers, or client calls.
5. **AI Performance Dashboard Page:** The historically discussed "AI Performance" page is missing from the frontend navigation, router, and UI.
6. **Backend REST Query APIs:** `backend/src/routes/swimmerRoutes.js` and `backend/src/controllers/swimmerController.js` are empty (0 bytes). No endpoints exist to fetch historical telemetry, athlete summaries, or session lists.
7. **Session Lifecycle Management:** No API or mechanism to start, pause, stop, or tag swimming sessions.
8. **Git Repository and .gitignore:** No git version control exists (`.git` is missing), and no `.gitignore` file exists.

---

## 11. Broken Features

1. **Frontend TypeScript Compilation (`frontend/src/App.tsx#L1223`)**
   - **Fault:** Line 1223 contains a stray character `x` following `export default App;`.
   - **Compiler Output:** `error TS2552: Cannot find name 'x'. Did you mean 'X'?`
   - **Unused Declarations:** Under `noUnusedLocals: true`, lines 184 (`ChartPanel`), 210 (`label`), and 379 (`swimmer1Metrics`) trigger `TS6133: declared but its value is never read`.
   - **Impact:** `npx tsc -b` exits with code 1. Application cannot be built for production.
2. **Frontend Linter Violations (`frontend/src/App.tsx`)**
   - 6 ESLint errors, including `react-hooks/set-state-in-effect` at line 361 (`setConnected(socket.connected)` inside `useEffect`), `@typescript-eslint/no-explicit-any` at line 69, and unused variables.
3. **Dead Header Controls (`frontend/src/App.tsx#L1184-L1197`)**
   - Search button (`<button aria-label="Search">`) and Notifications button (`<button aria-label="Notifications">`) have no `onClick` handlers or target states.
4. **Backend Stubs:**
   - `backend/src/controllers/swimmerController.js` (0 bytes)
   - `backend/src/routes/swimmerRoutes.js` (0 bytes)
   - `backend/src/services/socketService.js` (0 bytes)
   - `backend/src/utils/dataNormalizer.js` (0 bytes)
   Importing these empty files would yield empty module exports `{}`.

---

## 12. Data Flow Analysis

### 12.1 Swimmer 1 (Physiological / Simulated)
```
[External ESP32-C6 / Sim]
          │
          │ MQTT: "swimmer/1/data" (QoS 1)
          ▼
[backend/src/services/mqttService.js]
  - Topic match: "swimmer/1/data"
  - swimmerId = 1, dataType = "simulated"
  - DB Save: SwimmerData.create() -> MongoDB
  - Socket.IO: io.emit("swimmer:data", event)
          │
          │ WebSocket Event: "swimmer:data"
          ▼
[frontend/src/App.tsx]
  - handleTelemetry: event.dataType === "simulated"
  - setSwimmer1(data)
  - setSwimmer1History(prev => [...prev, { time, hr, velocity, fatigue }].slice(-1200))
  - Recharts renders HR, Velocity, Fatigue curves
```

#### Swimmer 1 Payload Schema (`swimmer/1/data`)
*Source:* `frontend/src/types/telemetry.ts#L2-L24`
```json
{
  "id": 1,
  "status": "Active",
  "stroke_type": "Freestyle",
  "hr": 142,
  "spo2": 98,
  "br": 28,
  "fatigue": 0.35,
  "velocity": 1.45,
  "distance": 125.0,
  "lap": 5,
  "length": 25,
  "timestamp": 1732400000000,
  "alert": "Normal",
  "imu": {
    "ax": 0.12,
    "ay": -0.05,
    "az": 0.98,
    "gx": 1.2,
    "gy": -0.4,
    "gz": 0.8
  }
}
```

---

### 12.2 Swimmer 2 (Bilateral IMU)
```
[Left MPU6050 Node]               [Right MPU6050 Node]
        │                                   │
        │ MQTT: "swimmer/2/left/imu"        │ MQTT: "swimmer/2/right/imu"
        ├───────────────────────────────────┤
        ▼                                   ▼
 [External Raspberry Pi Edge Processor] (ABSENT FROM WORKSPACE)
  - Pairs left & right packets
  - Calculates arrival_delta_ms, symmetry ratios, differences
        │
        │ MQTT: "swimmer/2/processed"
        ▼
[backend/src/services/mqttService.js]
  - Subscribes: "swimmer/2/left/imu", "swimmer/2/right/imu", "swimmer/2/processed"
  - DB Save: SwimmerData.create() -> MongoDB
  - Socket.IO: io.emit("swimmer:data", event)
        │
        │ WebSocket Event: "swimmer:data"
        ▼
[frontend/src/App.tsx]
  - if dataType === "left_imu": setLeftIMU(raw), setRawLeftHistory(slice(-1200))
  - if dataType === "right_imu": setRightIMU(raw), setRawRightHistory(slice(-1200))
  - if dataType === "bilateral_processed":
      - setProcessed(data)
      - Heuristic Stroke Detector (accel peak > baseline + 0.07, 450ms refractory)
      - Heuristic Turn Detector (gyro >= 180 dps, 12s cooldown)
      - setSwimmer2History(slice(-1200))
      - Recharts renders Bilateral Acceleration magnitude comparison
```

#### Swimmer 2 Raw IMU Payload Schema (`swimmer/2/left/imu` & `swimmer/2/right/imu`)
*Source:* `frontend/src/types/telemetry.ts#L26-L39`
```json
{
  "swimmer_id": 2,
  "node_id": "mpu6050_node_left",
  "side": "left",
  "seq": 1042,
  "timestamp_ms": 1732400000120,
  "ax_g": 0.052,
  "ay_g": -0.114,
  "az_g": 0.998,
  "gx_dps": 12.4,
  "gy_dps": -4.2,
  "gz_dps": 85.1,
  "accel_magnitude_g": 1.006
}
```

#### Swimmer 2 Bilateral Processed Payload Schema (`swimmer/2/processed`)
*Source:* `frontend/src/types/telemetry.ts#L42-L73`
```json
{
  "swimmer_id": 2,
  "data_type": "bilateral_processed",
  "left_source": "node_left",
  "right_source": "node_right",
  "left_session_id": "sess_left_101",
  "right_session_id": "sess_right_101",
  "left_seq": 1042,
  "right_seq": 1041,
  "left_timestamp_ms": 1732400000120,
  "right_timestamp_ms": 1732400000115,
  "pair_id": 521,
  "arrival_delta_ms": 5.0,
  "left_accel_magnitude_g": 1.006,
  "right_accel_magnitude_g": 0.985,
  "mean_accel_magnitude_g": 0.9955,
  "accel_magnitude_difference_g": 0.021,
  "left_gyro_magnitude_dps": 86.1,
  "right_gyro_magnitude_dps": 82.4,
  "mean_gyro_magnitude_dps": 84.25,
  "gyro_magnitude_difference_dps": 3.7,
  "accel_symmetry_ratio": 0.979,
  "gyro_symmetry_ratio": 0.957
}
```

#### Backend Egress Socket.IO Payload (`swimmer:data`)
*Source:* `backend/src/services/mqttService.js#L54-L60`
```json
{
  "swimmerId": 1,
  "dataType": "simulated",
  "topic": "swimmer/1/data",
  "receivedAt": "2026-11-24T02:45:00.000Z",
  "data": { /* Raw JSON object matching one of the schemas above */ }
}
```

#### Backend Database Schema (`SwimmerData`)
*Source:* `backend/src/models/SwimmerData.js#L4-L45`
```javascript
{
  swimmerId: Number,         // 1 or 2 (indexed)
  dataType: String,          // "simulated" | "left_imu" | "right_imu" | "bilateral_processed" (indexed)
  topic: String,             // MQTT topic
  receivedAt: Date,          // Server ingestion timestamp (indexed)
  deviceTimestamp: Number,   // data.timestamp ?? data.timestamp_ms
  data: mongoose.Schema.Types.Mixed, // Raw payload
  createdAt: Date,
  updatedAt: Date
}
```

---

## 13. Frontend Assessment

### Architecture and State Management
The frontend is built with React 19 and Vite 8, but violates modular architecture principles:
- **Monolithic File:** The entire UI layout, navigation, SVG icons, charts, metric cards, state hooks, and socket listener reside in a single file: `frontend/src/App.tsx` (1,223 lines).
- **No Client-Side Routing:** Navigation between `Overview`, `Swimmers`, `Analytics`, `Session History`, `Gamification`, and `Settings` is handled via a single `useState<Page>("Overview")` state variable. URLs do not update, preventing bookmarking, history traversal, or deep linking.
- **State Volatility:** All telemetry history is held in React state:
  - `swimmer1History`: array of up to 1,200 points.
  - `swimmer2History`: array of up to 1,200 points.
  - `rawLeftHistory`: array of up to 1,200 readings.
  - `rawRightHistory`: array of up to 1,200 readings.
  - `detectionEvents`: array of up to 100 candidate events.
  - Refreshing or closing the browser window permanently erases all dashboard charts and metrics.
- **Rendering Performance:** In `App.tsx#L359`, `socket.on("swimmer:data", handleTelemetry)` triggers up to 5 discrete React state updates on every packet. At high-frequency IMU rates (e.g., 50–100 Hz), this causes continuous re-rendering of the entire component tree, degrading performance.

### Design System and Styling
- **Tokens and Theme:** Implements a sports-analytics theme defined in `frontend/src/index.css` and `frontend/src/App.css`.
  - Background: `#f4f7f8` / `#F3F7F8`
  - Cards: `#ffffff`
  - Primary text: `#17343d` / `#082F3A`
  - Accent teal: `#187d82` / `#087F8C`
  - Borders: `#e3eaed` / `#E2E8F0`
- **Tailwind v4 vs. CSS Override Conflict:** `App.css` heavily uses `!important` declarations to override Tailwind utility classes (e.g., `.min-h-screen, main { background: var(--sm-bg) !important; }`, `.rounded-2xl { border-radius: 12px !important; }`). This creates CSS specificity issues.

### Visualization and Controls
- **Recharts Library:** `LineChart`, `ResponsiveContainer`, `XAxis`, `YAxis`, `CartesianGrid`, `Tooltip`, and `Legend` are used effectively with `isAnimationActive={false}` for live data.
- **Chart Zoom Controls:** Allows switching sample windows between 15, 30, 60, 120, 300, and 1,200 points (`frontend/src/App.tsx#L204-L221`).
- **Interactive Controls:**
  - Navigation links: Functional.
  - Mobile menu drawer: Functional.
  - Distance-per-stroke calibration input: Functional in component state.
  - Search and Notification icons: Non-functional (dead buttons).

---

## 14. Backend Assessment

### Structure and Routes
- **Entrypoint:** `backend/src/server.js` initializes Express 5, HTTP server, and Socket.IO.
- **Registered Routes:**
  - `GET /`: Returns `{ success: true, message: "Swimmer Monitoring System Backend is running" }`.
  - `GET /api/health`: Returns `{ success: true, server: "running", database: "connected" }`.
- **Unimplemented Route Stubs:**
  - `backend/src/routes/swimmerRoutes.js` is 0 bytes.
  - `backend/src/controllers/swimmerController.js` is 0 bytes.
  - `backend/src/services/socketService.js` is 0 bytes.
  - `backend/src/utils/dataNormalizer.js` is 0 bytes.

### MQTT Ingestion and Concurrency
- `backend/src/services/mqttService.js` connects via TCP to `process.env.MQTT_HOST:MQTT_PORT`.
- **Database Write Vulnerability:** In line 64, `await SwimmerData.create(...)` executes synchronously on every single incoming MQTT packet. There is no write batching, buffer queue, or throttling. If dual 50 Hz IMU sensors stream concurrently, the backend attempts 100+ separate MongoDB insert operations per second, which will quickly overwhelm standard MongoDB instances and spike latency.
- **Error Handling:** The database insert is wrapped in a `try/catch` block (`L63-L78`) ensuring that MongoDB write failures do not prevent `io.emit("swimmer:data")` from broadcasting to live clients.

### Database Design and Retention
- **Model:** `SwimmerData` stores raw payloads under `data: mongoose.Schema.Types.Mixed`.
- **Indexes:** Indexed on `swimmerId`, `dataType`, `receivedAt`, and compound `{ swimmerId: 1, receivedAt: -1 }`.
- **Data Retention & Expiry:** **None.** No TTL (Time-To-Live) index exists. No capped collection is used. At 100 packets/second, storage will grow by millions of documents weekly without an automated cleanup mechanism.

---

## 15. Telemetry and IMU Assessment

### Current Sampling & Packet Rate
- **Configured vs. Actual Rate:** Unknown in this repository because sensor firmware and edge publisher code are missing.
- **History Buffer:** Frontend stores up to 1,200 points per signal (`MAX_HISTORY = 1200`). At a 20 Hz sample rate, this provides only 60 seconds of history; at 50 Hz, only 24 seconds.

### Bilateral Pairing & Synchronization
- **Logic Location:** Pairing logic does NOT exist in the backend or frontend. It is assumed to occur on the Raspberry Pi before publishing to `swimmer/2/processed`.
- **Payload Evidence:** `Swimmer2ProcessedData` reports `pair_id`, `arrival_delta_ms`, `accel_symmetry_ratio`, and `gyro_symmetry_ratio`.
- **Robustness:** The backend has zero validation on whether paired packets have valid timestamps or matching sequence numbers. It blindly trusts the incoming JSON payload.

### Stroke, Turn, and Velocity Heuristics
- **Stroke Count Algorithm:**
  ```typescript
  // frontend/src/App.tsx line 318
  if (peak.accel > baseline + 0.07 && peak.accel > prev.accel && peak.accel >= next.accel && peak.timestampMs - lastStrokeTimestampRef.current >= 450)
  ```
  - *Assessment:* Extremely simplistic local maximum detector with a 450 ms refractory period. It has no digital filtering (no low-pass, high-pass, or Butterworth filtering), does not account for sensor orientation changes, and is highly prone to false positives from arm entry splash or vibrations.
- **Turn Candidate Algorithm:**
  ```typescript
  // frontend/src/App.tsx line 331
  const turnCandidate = sample.gyro >= 180 && timestampMs - lastTurnTimestampRef.current >= 12000;
  ```
  - *Assessment:* Checks only if mean gyroscope magnitude $\ge 180 \text{ dps}$ with a 12-second refractory lockout. It cannot distinguish between a tumble turn, an open turn, or sudden head movement.
- **Velocity Estimation:**
  - Computed purely as: $\text{velocity} = \frac{\text{strokeRate} \times \text{strokeLengthCalibration}}{60}$.
  - *Assessment:* Kinematic estimation requiring user manual calibration. It is not an integrated IMU velocity solution.

---

## 16. ML Readiness Assessment

### Current Status: Unready (Level 0 / 5)
1. **Model & Inference Code:** Completely absent. No Python inference services, no ONNX runtime, no TensorFlow.js, no PyTorch models.
2. **Dataset Collection Readiness:**
   - *Positive:* Raw 6-axis IMU data (`ax_g`, `ay_g`, `az_g`, `gx_dps`, `gy_dps`, `gz_dps`, `accel_magnitude_g`) is stored in MongoDB `SwimmerData` collection under `dataType: "left_imu"` and `"right_imu"`.
   - *Blockers:*
     - Telemetry is unlabelled (no stroke label, no trial ID, no swimmer ground truth).
     - Telemetry is unlinked to sessions (no session ID stored in `SwimmerData`).
     - No REST API or export script exists to dump data to CSV, Parquet, or Pandas DataFrames.
3. **Real-Time Inference Readiness:**
   - The current architecture lacks an inference pipeline. Running inference in the browser on unthrottled Socket.IO packets would degrade rendering; running it in Node.js would require C++ bindings or ONNX Runtime. The appropriate architectural location is an edge inference worker on the Raspberry Pi or a dedicated Python inference worker.

---

## 17. AI / Gemini Readiness Assessment

### Current Status: Non-Existent / Stub Dependency
- **Installed Package:** `@google/genai`: `^3.6.1` is listed in `backend/package.json`.
- **Environment Variable:** `GEMINI_API_KEY` is present in `backend/.env`.
- **Implementation:** **Zero lines of code.** A global regex search across `backend/src/` and `frontend/src/` for `genai`, `gemini`, and `google` yields zero code references.
- **Routes & UI:** There are no AI routes in Express, no LLM prompt templates, no rate-limiting or quota handling, and no "AI Performance" page in the dashboard.
- **Conclusion:** The Gemini integration has never been built in this codebase.

---

## 18. Session Management Assessment

### Current Status: Orphan Schema / Unimplemented
- **Backend Model:** `backend/src/models/Session.js` defines an active/completed session schema with metrics (`totalDistance`, `totalLaps`, `averageHeartRate`, etc.).
- **Integration Deficit:**
  - `Session.js` is never imported anywhere in `backend/src/`.
  - `SwimmerData` schema does not contain a `sessionId` foreign key or field.
  - `mqttService.js` does not tag incoming packets with an active session ID.
  - There are no API endpoints to start, pause, stop, or query sessions.
- **Frontend Deficit:** `Session History` page in `frontend/src/App.tsx#L807-L836` is a static placeholder stating that session storage is not connected.
- **Conclusion:** Swimming data cannot be grouped into discrete workouts or training sessions.

---

## 19. Gamification Assessment

### Current Status: Static Prototype Mockup
- **Implementation:** `frontend/src/App.tsx#L839-L938` (`renderGamification()`).
- **Computed Values:** None. All values are hardcoded string literals:
  - Level: "Pool Rookie (Level 1)"
  - XP: "0 / 500 XP"
  - Streaks: "0 days"
  - Challenges: 3 hardcoded static challenges ("Consistency starter", "Distance builder", "Technique explorer").
  - Badges: 6 hardcoded badges ("First Splash", "On a Roll", "Distance Maker", etc.), all displaying "Locked".
- **Backend Support:** Zero database schemas or endpoints for user profiles, XP, badges, or streaks.
- **Conclusion:** Pure visual placeholder for UI evaluation.

---

## 20. Build and Test Results

All commands were run strictly in non-mutating mode. Exact terminal commands and outputs are recorded below.

### Command 1: Git Status Check
- **Command:** `git status`
- **Working Directory:** `C:\Users\hp\Swimmer_Monitoring_System`
- **Exit Code:** 1 (128)
- **Output:**
  ```
  fatal: not a git repository (or any of the parent directories): .git
  ```
- **Finding:** The workspace is not initialized as a git repository. No git tracking or commit history exists.

### Command 2: Git Log Check
- **Command:** `git log --oneline -20`
- **Working Directory:** `C:\Users\hp\Swimmer_Monitoring_System`
- **Exit Code:** 1 (128)
- **Output:**
  ```
  fatal: not a git repository (or any of the parent directories): .git
  ```

### Command 3: Frontend TypeScript Typecheck
- **Command:** `cd frontend; npx tsc -b`
- **Working Directory:** `C:\Users\hp\Swimmer_Monitoring_System\frontend`
- **Exit Code:** 1
- **Exact Output:**
  ```
  src/App.tsx(184,10): error TS6133: 'ChartPanel' is declared but its value is never read.
  src/App.tsx(210,9): error TS6133: 'label' is declared but its value is never read.
  src/App.tsx(379,9): error TS6133: 'swimmer1Metrics' is declared but its value is never read.
  src/App.tsx(1223,1): error TS2552: Cannot find name 'x'. Did you mean 'X'?
  ```
- **Finding:** Frontend compilation fails due to 4 compiler errors, including a syntax error (`x`) at the bottom of `App.tsx`.

### Command 4: Frontend Linter Check
- **Command:** `cd frontend; npm run lint`
- **Working Directory:** `C:\Users\hp\Swimmer_Monitoring_System\frontend`
- **Exit Code:** 1
- **Exact Output:**
  ```
  > frontend@0.0.0 lint
  > eslint .

  C:\Users\hp\Swimmer_Monitoring_System\frontend\src\App.tsx
      69:24  error  Unexpected any. Specify a different type                               @typescript-eslint/no-explicit-any
     184:10  error  'ChartPanel' is defined but never used                                 @typescript-eslint/no-unused-vars
     210:9   error  'label' is assigned a value but never used                             @typescript-eslint/no-unused-vars
     361:5   error  Error: Calling setState synchronously within an effect can trigger cascading renders  react-hooks/set-state-in-effect
     379:9   error  'swimmer1Metrics' is assigned a value but never used                   @typescript-eslint/no-unused-vars
    1223:1   error  Expected an assignment or function call and instead saw an expression  @typescript-eslint/no-unused-expressions

  ✖ 6 problems (6 errors, 0 warnings)
  ```

### Command 5: Backend Syntax Verification
- **Command:** `node --check` across `backend/src/**/*.js`
- **Working Directory:** `C:\Users\hp\Swimmer_Monitoring_System`
- **Exit Code:** 0
- **Exact Output:**
  ```
  server.js: Valid
  database.js: Valid
  mqtt.js: Valid
  swimmerController.js: Valid (0 B)
  Session.js: Valid
  SwimmerData.js: Valid
  swimmerRoutes.js: Valid (0 B)
  mqttService.js: Valid
  socketService.js: Valid (0 B)
  dataNormalizer.js: Valid (0 B)
  ```

### Command 6: Backend Tests
- **Command Check:** `backend/package.json` line 7 defines `"test": "echo \"Error: no test specified\" && exit 1"`.
- **Finding:** No test suite exists for backend or frontend.

---

## 21. Technical Debt

1. **Monolithic Frontend Architecture:** `frontend/src/App.tsx` contains 1,223 lines mixing routing, layout, socket listeners, heuristic signal processing, SVG navigation, and chart configurations.
2. **Unused Dependencies:**
   - Backend: `@google/genai` is installed but never imported.
   - Frontend: `axios` is installed but never imported.
3. **Empty Source Files:** Four 0-byte stub files (`swimmerController.js`, `swimmerRoutes.js`, `socketService.js`, `dataNormalizer.js`) clutter the codebase without implementation.
4. **CSS Specificity Hacks:** `App.css` contains dozens of `!important` flags to force style overrides over Tailwind v4 classes.
5. **Lack of Timeseries Optimization:** MongoDB collection `swimmerdatas` uses standard B-tree indexing rather than MongoDB Time Series collections (`timeseries: { timeField: "receivedAt", metaField: "swimmerId" }`), causing inefficient disk usage.
6. **No Data Validation:** `JSON.parse(payload.toString())` in `mqttService.js` is executed without schema validation (e.g., Zod, Joi). Corrupted packets will crash or poison the database.

---

## 22. Risks

1. **Security & Secrets Exposure (HIGH):**
   - Credentials are stored directly in `backend/.env` (including `MONGODB_URI`, `GEMINI_API_KEY`, `MQTT_USERNAME`, `MQTT_PASSWORD`).
   - The workspace lacks a `.gitignore` file and is not a git repository. Any initial commit without manual setup will immediately commit database credentials and API keys into version control history.
2. **Database Denial of Service under Load (HIGH):**
   - High-rate MQTT ingestion executes unbuffered `SwimmerData.create()` writes. Under dual 50 Hz sensor streams, the backend will attempt 100+ writes/sec, leading to thread pool exhaustion, high connection counts, and database drops.
3. **Frontend Memory Leak & Crash (MEDIUM):**
   - App maintains up to 4 arrays of 1,200 objects in React state (`4,800` total objects) and updates state on every raw IMU packet. At high frequencies, React 19 will experience render thrashing and garbage collection spikes.
4. **Single Point of Failure (HIGH):**
   - If the external Raspberry Pi or MQTT broker goes offline, the backend enters an unhandled reconnection loop, and the frontend displays only stale data or disconnect warnings.
5. **Missing Upstream Code (HIGH):**
   - Hardware firmware and edge synchronization logic reside outside this repository. Changes to hardware contracts cannot be verified locally.

---

## 23. Recommended Development Roadmap

```
Phase 1: Stabilization & Fixes (Dependencies: None)
   ├── Initialize Git & .gitignore (prevent secret commits)
   ├── Fix App.tsx compilation error (remove 'x', clean unused vars)
   └── Decompose App.tsx into modular components and pages

Phase 2: Data Pipeline & Ingestion Robustness (Dependencies: Phase 1)
   ├── Introduce Zod payload validation in backend
   ├── Implement MongoDB write batching / buffer queue (bulkWrite)
   ├── Add TTL or capped retention to SwimmerData collection
   └── Convert SwimmerData into MongoDB Time Series collection

Phase 3: Session Management & REST APIs (Dependencies: Phase 2)
   ├── Implement Session CRUD routes (start/pause/stop session)
   ├── Associate incoming telemetry with active sessionId
   ├── Implement REST history query endpoints (/api/swimmers, /api/sessions)
   └── Connect frontend Session History page to real API data

Phase 4: Algorithmic Migration & Edge Integration (Dependencies: Phase 2)
   ├── Move stroke and turn candidate detection from React UI to Backend / Edge
   ├── Import or author Raspberry Pi bilateral synchronization scripts
   ├── Add firmware repository or submodule for ESP32/MPU6050
   └── Validate heuristics against calibrated benchmark data

Phase 5: ML Pipeline & AI Analytics (Dependencies: Phase 3, Phase 4)
   ├── Build telemetry data export CLI (export sessions to CSV/Parquet)
   ├── Collect and label swimming dataset across stroke styles
   ├── Train stroke classification / turn detection models (PyTorch/Scikit-Learn)
   ├── Integrate Gemini API in backend for post-session performance coaching
   └── Build dedicated AI Performance page in frontend
```

---

## 24. Recommended Immediate Priorities (Top 5)

1. **Initialize Git Version Control and Create `.gitignore`**
   - *Justification:* Prevents accidental commitment of database credentials (`MONGODB_URI`), MQTT passwords, and `GEMINI_API_KEY` currently sitting unversioned in `backend/.env`.
2. **Fix Syntax and TypeScript Compilation Errors in `frontend/src/App.tsx`**
   - *Justification:* The frontend build is currently broken (`error TS2552: Cannot find name 'x'` at line 1223, plus unused variables). Fixing these restores `npm run build` and enables development.
3. **Decompose `frontend/src/App.tsx` into Clean Components and Add React Router**
   - *Justification:* The 1,223-line monolithic component is unmaintainable, untestable, and suffers from render thrashing. Splitting it into pages (`Overview`, `Swimmers`, `Analytics`, `SessionHistory`, `Settings`) and components (`MetricCard`, `ChartZoomControls`) is essential for further feature work.
4. **Implement Backend Write Batching for MQTT Telemetry**
   - *Justification:* Direct unbuffered `SwimmerData.create()` on every single packet will saturate MongoDB when real dual-IMU 50 Hz hardware is connected. A rolling buffer flushing with `bulkWrite()` every 500–1,000 ms is required.
5. **Implement Session Lifecycle and Connect Telemetry to Sessions**
   - *Justification:* Telemetry currently flows as an anonymous unlinked stream. Without a session start/stop mechanism and session ID association, historical analytics, ML training dataset collection, and performance coaching are impossible.

---

## Appendix: Protected Integration Contracts

The following network topics, payloads, and data formats constitute the integration boundary with external microcontrollers and edge processors. **These contracts must not be modified without synchronized updates to firmware and edge scripts.**

### A.1 MQTT Subscribed Topics (Backend)
- `swimmer/1/data`: Simulated physiological & single IMU stream (ESP32-C6)
- `swimmer/2/left/imu`: Raw 6-axis IMU packet from Left sensor node (MPU6050)
- `swimmer/2/right/imu`: Raw 6-axis IMU packet from Right sensor node (MPU6050)
- `swimmer/2/processed`: Edge-paired bilateral metrics from Raspberry Pi

### A.2 Protected Payload Schemas

#### Contract 1: `swimmer/1/data`
```json
{
  "id": 1,
  "status": "string",
  "stroke_type": "string",
  "hr": "number (BPM)",
  "spo2": "number (%)",
  "br": "number (breaths/min)",
  "fatigue": "number (0.0 - 1.0)",
  "velocity": "number (m/s)",
  "distance": "number (m)",
  "lap": "number",
  "length": "number (m)",
  "timestamp": "number (epoch ms)",
  "alert": "string",
  "imu": {
    "ax": "number (g)",
    "ay": "number (g)",
    "az": "number (g)",
    "gx": "number (dps)",
    "gy": "number (dps)",
    "gz": "number (dps)"
  }
}
```

#### Contract 2: `swimmer/2/left/imu` and `swimmer/2/right/imu`
```json
{
  "swimmer_id": "number (2)",
  "node_id": "string",
  "side": "left | right",
  "seq": "number (incrementing)",
  "timestamp_ms": "number (epoch ms)",
  "ax_g": "number (g)",
  "ay_g": "number (g)",
  "az_g": "number (g)",
  "gx_dps": "number (deg/s)",
  "gy_dps": "number (deg/s)",
  "gz_dps": "number (deg/s)",
  "accel_magnitude_g": "number (g)"
}
```

#### Contract 3: `swimmer/2/processed`
```json
{
  "swimmer_id": "number (2)",
  "data_type": "bilateral_processed",
  "left_source": "string",
  "right_source": "string",
  "left_session_id": "string",
  "right_session_id": "string",
  "left_seq": "number",
  "right_seq": "number",
  "left_timestamp_ms": "number (epoch ms)",
  "right_timestamp_ms": "number (epoch ms)",
  "pair_id": "number",
  "arrival_delta_ms": "number (ms)",
  "left_accel_magnitude_g": "number (g)",
  "right_accel_magnitude_g": "number (g)",
  "mean_accel_magnitude_g": "number (g)",
  "accel_magnitude_difference_g": "number (g)",
  "left_gyro_magnitude_dps": "number (dps)",
  "right_gyro_magnitude_dps": "number (dps)",
  "mean_gyro_magnitude_dps": "number (dps)",
  "gyro_magnitude_difference_dps": "number (dps)",
  "accel_symmetry_ratio": "number (0.0 - 1.0)",
  "gyro_symmetry_ratio": "number (0.0 - 1.0)"
}
```

### A.3 Socket.IO Broadcast Contract
- **Event Name:** `swimmer:data`
- **Payload Format:**
```json
{
  "swimmerId": 1,
  "dataType": "simulated | left_imu | right_imu | bilateral_processed",
  "topic": "string",
  "receivedAt": "string (ISO 8601)",
  "data": { /* Schema matching Contract 1, 2, or 3 */ }
}
```
