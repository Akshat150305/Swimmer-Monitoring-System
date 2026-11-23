# Project State: Swimmer Monitoring System

**Current Phase:** PHASE 3 — SESSION MANAGEMENT (END-TO-END)  
**Last Updated:** November 24, 2026, 04:30 IST  
**Git Commit:** Ready for phase-2 commit

---

## 1. Master Phase Tracking Table

| Phase | Title | Status | Completion Date |
| :--- | :--- | :--- | :--- |
| **Phase 0a** | Reconciliation of Pre-Existing Work | **DONE-VERIFIED** | 2026-11-24 |
| **Phase 0b** | Edge/Firmware Read-Only Audit | **DONE-VERIFIED** | 2026-11-24 |
| **Phase 1** | Stabilization (Git, Build Fix, Modular UI, Replay Tool) | **DONE-VERIFIED** | 2026-11-24 |
| **Phase 2** | Backend Ingestion Robustness + REST API | **DONE-VERIFIED** | 2026-11-24 |
| **Phase 3** | Session Management (End-to-End) | **IN PROGRESS** | - |
| **Phase 4** | Labeled Data Collection Mode | NOT STARTED | - |
| **Phase 5** | ML Dataset Research | NOT STARTED | - |
| **Phase 6** | Data Preparation & Synthetic Generator | NOT STARTED | - |
| **Phase 7** | ML Models (Handcrafted Baseline + Deep Model) | NOT STARTED | - |
| **Phase 8** | Real-Time Inference Service | NOT STARTED | - |
| **Phase 9** | Stroke Events, Stroke Rate, Turns, Laps, Distance | NOT STARTED | - |
| **Phase 10** | "Swimming Intelligence" Frontend Page | NOT STARTED | - |
| **Phase 11** | Gemini AI Performance Analysis | NOT STARTED | - |
| **Phase 12** | Gamification Engine (Persisted & Data-Driven) | NOT STARTED | - |
| **Phase 13** | Hardening, Documentation, Final Verification | NOT STARTED | - |

---

## 2. Pre-Existing User Work Inventory & Plan Adaptations

| Item / File | Detected State | Status | Plan Adaptation Decision |
| :--- | :--- | :--- | :--- |
| `firmware/` (`Swimmer2_Left_IMU_MQTT.ino`, `Swimmer2_Right_IMU_MQTT.ino`) | Sanitized: credentials replaced with placeholders | Working-verified | **KEEP TRACKED (SANITIZED)**. Reference firmware with true sensor config. |
| `edge_rpi/` (`synchronizer.py`, `imu_receiver_v2.py`, `swimmer1_simulator.py`, config) | Newly added reference files (~57 KB total) | Implemented-unverified | **KEEP AS IS (READ-ONLY)**. Protected edge processing code. |
| `backend/src/server.js`, `mqttService.js`, `database.js`, `mqtt.js` | Express, Mongoose, MQTT, Socket.IO | Implemented-unverified | **IMPROVE MINIMALLY**. Keep contracts, add Zod & batching. |
| `backend/src/models/Session.js` | Orphan Mongoose schema | Prototype | **INTEGRATE WITH**. Connect to ingestion and REST APIs. |
| `backend/src/models/SwimmerData.js` | MongoDB telemetry schema | Implemented-unverified | **IMPROVE MINIMALLY**. Add nullable `sessionId` and TTL policy. |
| Backend stubs (4 files: routes, controller, socket, normalizer) | 0-byte empty files | Broken / Empty | **REPLACE / IMPLEMENT**. Implement real REST endpoints. |
| `frontend/src/App.tsx` | 1,223-line monolithic component | Partial (broken build) | **IMPROVE & MODULARIZE**. Fix syntax error `x`, split components, add React Router. |
| Frontend heuristic stroke/turn detectors | Naive client-side peak/threshold logic | Prototype | **REPLACE IN PHASE 9**. Move to testable server/edge modules. |
| Frontend Session History & Gamification | Static UI mockups | Prototype / Mock | **REPLACE WITH REAL**. Connect to backend REST in Phases 3 & 12. |
| Gemini AI Integration | `@google/genai` installed, 0 lines of code | Missing | **IMPLEMENT NEW** in Phase 11 with server-side safety and mocks. |

---

## 2b. Architectural Decisions & Domain Constraints

1. **Pi Arrival Pairing vs. ML Raw Alignment:**
   - The Raspberry Pi synchronizer pairs left/right packets based on Pi arrival time (`receive_monotonic_ns`) within a 10 ms tolerance. This arrival time is subject to Wi-Fi transmission jitter, queuing delays, and OS scheduling on the Pi, making it unreliable for microsecond-level ML limb coordination analysis.
   - For ML dataset export (Phases 2 & 4) and training (Phases 6 & 7), the pipeline will export and ingest the **RAW per-side streams** (`swimmer/2/left/imu` and `swimmer/2/right/imu`) with `seq`, device `timestamp_ms`, AND `receive_monotonic_ns`, independent of the Pi's processed pairs.
   - Offline alignment will evaluate inter-node clock offset and drift using sequence continuity and device timestamp deltas.
2. **Sensor Sampling Rate, Decimation, and Bandwidth:**
   - In firmware (`Swimmer2_Left_IMU_MQTT.ino` and `Swimmer2_Right_IMU_MQTT.ino`), the MPU6050 is read at 100 Hz (`SAMPLE_INTERVAL_US = 10000`).
   - Every second sample is published to MQTT (`if (sampleCount % 2 != 0) return;`), producing a 50 Hz published rate via **decimation** rather than moving-average filtering.
   - The hardware Digital Low-Pass Filter (DLPF) is set to 44 Hz (`MPU6050_BAND_44_HZ`).
   - *Aliasing implication:* Because the 44 Hz analog cut-off exceeds the 25 Hz Nyquist frequency of the 50 Hz publish rate, frequency components between 25 Hz and 44 Hz will alias into the 0–25 Hz band. However, swimming arm stroke cycles occur at 0.5–2.5 Hz (30–150 SPM), which is far below 25 Hz. Digital low-pass filtering (e.g., 5 Hz Butterworth) in preprocessing will isolate clean stroke kinematics while eliminating aliased high-frequency motor/splash noise.

---

## 3. Phase Log & Verification Records

### Phase 0a: Reconciliation of Pre-Existing Work
- **What was done:**
  1. Full recursive inventory of workspace files and directories.
  2. Detected presence of reference folders `edge_rpi/` and `firmware/` added since earlier audit.
  3. Re-evaluated previous audit findings: verified that broken build (`App.tsx` line 1223 `x`), 0-byte backend stubs, orphaned `Session.js`, and missing Gemini/ML assets remain true.
  4. Executed non-mutating checks: `cd frontend; npx tsc -b` (failed, 4 errors), `cd frontend; npm run lint` (failed, 6 errors), `node --check` across backend files (passed).
  5. Produced `docs/PRE_EXISTING_WORK.md` and initialized `PROJECT_STATE.md`.
- **Files Created:**
  - `docs/PRE_EXISTING_WORK.md`
  - `PROJECT_STATE.md`
- **Commands Run & Exact Results:**
  - `Get-ChildItem -Path . -Force` -> Showed `backend`, `frontend`, `edge_rpi`, `firmware`, `PROJECT_AUDIT_REPORT.md`.
  - `cd frontend; npx tsc -b` -> Exited code 1 with 4 errors (`ChartPanel`, `label`, `swimmer1Metrics`, and `Cannot find name 'x'`).
  - `cd frontend; npm run lint` -> Exited code 1 with 6 errors.
  - `node --check` across `backend/src/**/*.js` -> Exited code 0, all files syntactically valid.
- **Known Issues:**
  - Workspace is not yet a git repository (will be initialized in Phase 1).
  - Credentials in `backend/.env` must be protected before any git commit.
- **Decisions & Reasons:**
  - Strictly observe Rule 3: `edge_rpi/` and `firmware/` are treated as reference-only and will not be edited.

### Phase 0b: Edge/Firmware Read-Only Audit
- **What was done:**
  1. Inspected all Arduino sketches in `firmware/` and edge Python scripts in `edge_rpi/`.
  2. Documented exact hardware configs, sampling rates (100 Hz MPU6050 sample, 50 Hz MQTT publish per side).
  3. Analyzed `synchronizer.py` pairing mechanics based on Pi arrival monotonic time (`receive_monotonic_ns`) with 10 ms tolerance.
  4. Clarified script roles: `imu_receiver_v2.py` is the active production receiver and synchronizer publisher on the Pi.
  5. Documented logging architecture, calibration, and session ID mechanics.
  6. Authored `docs/EDGE_FIRMWARE_AUDIT.md` and codified `docs/DATA_CONTRACTS.md`.
- **Files Created:**
  - `docs/EDGE_FIRMWARE_AUDIT.md`
  - `docs/DATA_CONTRACTS.md`
- **Commands Run & Exact Results:**
  - File reading and inspections (non-mutating).
- **Known Issues:**
  - Swimmer 2 telemetry is unlabelled bench/stationary data; needs live in-water recording.
- **Decisions & Reasons:**
  - Frozen core contracts `swimmer/1/data`, `swimmer/2/left/imu`, `swimmer/2/right/imu`, `swimmer/2/processed`, and `swimmer:data`.

### Phase 1: Stabilization (Git, Build Fix, Modular UI, Replay Tool)
- **What was done:**
  1. Sanitized firmware reference files (`WIFI_PASSWORD` and `MQTT_PASSWORD` replaced with placeholders `YOUR_WIFI_PASSWORD` and `YOUR_MQTT_PASSWORD`).
  2. Re-ran whole-workspace secret scan; confirmed no real secret values are present outside ignored `.env`.
  3. Initialized git repository, created `.gitignore`, `.env.example` files, and executed initial commit (`phase-0`).
  4. Fixed frontend build: resolved syntax error `x` on line 1223 of `App.tsx`, cleaned unused variables under `noUnusedLocals`, resolved `react-hooks/set-state-in-effect`.
  5. Installed `react-router-dom` and decomposed `App.tsx` into modular architecture:
     - `src/components/`: `Layout.tsx`, `MetricCard.tsx`, `SectionHeading.tsx`, `ChartZoomControls.tsx`, `NotificationDrawer.tsx`, `SearchModal.tsx`.
     - `src/pages/`: `Overview.tsx`, `Swimmers.tsx`, `Analytics.tsx`, `SessionHistory.tsx`, `SwimmingIntelligence.tsx`, `AIPerformance.tsx`, `Gamification.tsx`, `Settings.tsx`.
     - `src/hooks/`: `useTelemetry.ts` with ref buffering and throttled 8 Hz state flushing.
     - `src/lib/`: `signalUtils.ts`.
     - `src/types/`: `telemetry.ts`, `context.ts`.
  6. Performance: Decoupled incoming Socket.IO events from React renders via mutable refs; flush batched at 8 Hz (125 ms), preventing render thrashing at $\ge 100$ Hz.
  7. Made dead UI real: Search opens `SearchModal` navigation; Notifications opens `NotificationDrawer` with detection events; Settings displays live packet rate and topic counts.
  8. Updated backend `server.js` and `mqttService.js`: `/api/health` reports real `mongoose.connection.readyState`, real MQTT connection status, and last-packet timestamps per topic.
  9. Built Dev Replay Tool in `tools/replay/replay.js` supporting configurable rates (1–100 Hz), duration, loss, jitter, duplicates, and reordering. Documented in `docs/RUNBOOK.md`.
- **Files Created / Modified:**
  - `frontend/src/components/*`
  - `frontend/src/pages/*`
  - `frontend/src/hooks/useTelemetry.ts`
  - `frontend/src/lib/signalUtils.ts`
  - `frontend/src/types/context.ts`
  - `frontend/src/types/telemetry.ts`
  - `frontend/src/App.tsx`
  - `backend/src/server.js`
  - `backend/src/services/mqttService.js`
  - `tools/replay/replay.js`
  - `docs/RUNBOOK.md`
- **Commands Run & Exact Results:**
  - `cd frontend; npx tsc -b` -> Exited code 0 (clean).
  - `cd frontend; npm run lint` -> Exited code 0 (clean).
  - `cd frontend; npm run build` -> Exited code 0 (built in 843ms).
  - `node --check` across backend files -> Exited code 0 (clean).
- **Known Issues:**
  - Real hardware/Pi offline in local environment; replay tool available for development.
- **Decisions & Reasons:**
  - Export raw per-side streams for ML rather than relying on Pi arrival time pairing.
  - Documented 100 Hz to 50 Hz decimation vs DLPF 44 Hz filter bandwidth.

---

### Phase 2: Backend Ingestion Robustness + REST API
- **What was done:**
  1. Installed `zod` in backend.
  2. Implemented `backend/src/utils/dataNormalizer.js` with Zod validation schemas for all 3 contracts (Swimmer 1 physio, Swimmer 2 left/right IMU, Swimmer 2 processed bilateral). Enabled `.passthrough()` for non-breaking additive fields and tracked rejection counters.
  3. Updated `backend/src/models/SwimmerData.js` with nullable `sessionId`, `source`, `expiresAt`, TTL index, and compound indexes.
  4. Implemented `backend/src/services/telemetryBatcher.js` with high-throughput batch insertion (`insertMany`, 500 ms interval, 250 batch limit) and backpressure protection (dropping oldest when queue exceeds 5000) to safely handle ~151 packets/sec ingestion load.
  5. Implemented `backend/src/services/qualityTracker.js` tracking packet rates (Hz), sequence gaps, duplicates, out-of-order count, sequence resets, arrival skew, and computed quality scores.
  6. Implemented `backend/src/services/socketService.js` managing Socket.IO lifecycle and periodic 1 Hz `swimmer:quality` event broadcasts.
  7. Updated `backend/src/services/mqttService.js` to validate via `dataNormalizer`, record quality via `qualityTracker`, broadcast live via `socketService`, and batch persist via `telemetryBatcher`, removing performance-degrading per-packet console logging.
  8. Implemented full REST API in `backend/src/controllers/swimmerController.js` and `backend/src/routes/swimmerRoutes.js`:
     - `GET /api/swimmers`: lists athletes with live connection state, Hz, and quality score.
     - `GET /api/swimmers/:id/latest`: retrieves latest telemetry per dataType.
     - `GET /api/swimmers/:id/history`: queries historical telemetry with filters (`dataType`, `sessionId`, `startTime`, `endTime`, `limit`, `downsample`).
     - `GET /api/swimmers/:id/quality`: returns detailed stream quality diagnostics.
     - `GET /api/swimmers/:id/export`: streams raw left/right IMU + processed bilateral data as CSV or JSON.
  9. Documented all endpoints and events in `docs/API.md`.
  10. Built native Node 24 test suite (`node --test`) covering Zod validation, quality tracking, batching backpressure, and REST API routes (22 tests passing).
- **Files Created / Modified:**
  - `backend/package.json`
  - `backend/src/models/SwimmerData.js`
  - `backend/src/utils/dataNormalizer.js`
  - `backend/src/services/telemetryBatcher.js`
  - `backend/src/services/qualityTracker.js`
  - `backend/src/services/socketService.js`
  - `backend/src/services/mqttService.js`
  - `backend/src/controllers/swimmerController.js`
  - `backend/src/routes/swimmerRoutes.js`
  - `backend/src/server.js`
  - `backend/test/dataNormalizer.test.js`
  - `backend/test/qualityTracker.test.js`
  - `backend/test/telemetryBatcher.test.js`
  - `backend/test/apiRoutes.test.js`
  - `docs/API.md`
- **Commands Run & Exact Results:**
  - `cd backend; npm test` -> Exited code 0 (22 tests passed in 1314ms).
  - `cd frontend; npm run build` -> Exited code 0 (built in 856ms).
- **Known Issues:** None. Ingestion robustness and REST APIs verified.
- **Decisions & Reasons:**
  - Kept Mongo document structure backward-compatible with legacy database records.
  - Used batch insertions with backpressure queue dropping oldest packets rather than blocking the Node event loop under heavy load.

---

## 4. Open Blockers
- **None.**

---

## 5. NEXT ACTION
- Commit Phase 2: `phase-2: backend ingestion robustness and rest api`.
- Begin **Phase 3: Session Management (End-to-End)**:
  - Verify and upgrade `backend/src/models/Session.js` schema (pool length, stroke type, athlete metadata, metrics, status).
  - Implement session lifecycle service and REST endpoints (`POST /api/sessions/start`, `POST /api/sessions/:id/stop`, `GET /api/sessions`, `GET /api/sessions/:id`).
  - Attach active session UUID to incoming telemetry in `mqttService`.
  - Calculate session summaries on stop (duration, total distance, average HR, stroke count, average velocity, quality score).
  - Connect frontend `SessionHistory.tsx` to real API with session details drawer/modal.
  - Test session lifecycle with unit/integration tests and commit `phase-3`.
