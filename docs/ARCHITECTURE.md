# Swimmer Monitoring System — End-to-End System Architecture

This document provides a comprehensive technical overview of the architecture, data pipeline, communication protocols, latency characteristics, and component boundaries of the **Swimmer Monitoring System**.

---

## 1. High-Level Architecture Overview

The system captures high-rate bilateral inertial measurement unit (IMU) telemetry and physiological metrics from swimmers, ingests and validates the data in real-time, infers swimming strokes via an ONNX machine learning model, detects physical kinematic events (strokes, turns, laps), provides automated Gemini AI biomechanical feedback, and renders a reactive sports analytics dashboard.

```
+---------------------------------------------------------------------------------------------------------+
|                                             HARDWARE TIER                                               |
|                                                                                                         |
|   +-----------------------+                         +-----------------------+                           |
|   |   ESP8266 Left IMU    |                         |   ESP8266 Right IMU   |                           |
|   |  MPU6050 (100 Hz /    |                         |  MPU6050 (100 Hz /    |                           |
|   |   50 Hz decimation)   |                         |   50 Hz decimation)   |                           |
|   +-----------+-----------+                         +-----------+-----------+                           |
+---------------|-------------------------------------------------|---------------------------------------+
                | WiFi (MQTT QoS 0)                               | WiFi (MQTT QoS 0)
                | `swimmer/2/left/imu`                            | `swimmer/2/right/imu`
                v                                                 v
+---------------------------------------------------------------------------------------------------------+
|                                               EDGE TIER                                                 |
|                                                                                                         |
|                                     Raspberry Pi Edge Gateway                                           |
|                         [synchronizer.py / imu_receiver_v2.py / mqtt_client]                            |
|                                                                                                         |
|   1. Monotonic packet arrival matching (10 ms temporal tolerance window)                                |
|   2. Bilateral acceleration & gyro magnitude computation                                                |
|   3. Dynamic symmetry ratio calculation                                                                 |
|   4. Bilateral processed publication -> `swimmer/2/processed`                                           |
|                                                                                                         |
|   (Simulated Physiological Stream: Swimmer 1 -> `swimmer/1/data`)                                       |
+-------------------------------------------------+-------------------------------------------------------+
                                                  |
                                                  | Mosquitto MQTT Broker (TCP 1883)
                                                  v
+---------------------------------------------------------------------------------------------------------+
|                                              BACKEND TIER                                               |
|                                                                                                         |
|                                     Node.js / Express Server (Port 3000)                                |
|                                                                                                         |
|   +-------------------+       +--------------------+       +---------------------+                      |
|   |  MQTT Subscriber  | ----> |   DataNormalizer   | ----> |   QualityTracker    |                      |
|   | (Paho / MQTT.js)  |       | (Zod Passthrough)  |       | (Hz, Jitter, Skew)  |                      |
|   +-------------------+       +---------+----------+       +----------+----------+                      |
|                                         |                             |                                 |
|                                         v                             v                                 |
|                               +--------------------+       +---------------------+                      |
|                               |  TelemetryBatcher  |       |  KinematicsService  |                      |
|                               | (insertMany 500ms) |       | (Cycles, Turns, Lap)|                      |
|                               +---------+----------+       +----------+----------+                      |
|                                         |                             |                                 |
|                                         v                             v                                 |
|                              +----------------------+      +---------------------+                      |
|                              | MongoDB Database     |      |  InferenceService   |                      |
|                              | - swimmer_data (TTL) |      | (Circular Buffers)  |                      |
|                              | - sessions           |      +----------+----------+                      |
|                              | - gamification       |                 | (Stdio IPC)                     |
|                              +----------------------+                 v                                 |
|                                         |                  +---------------------+                      |
|                                         |                  | Python ONNX Worker  |                      |
|                                         |                  | (RF Stroke Classif) |                      |
|                                         |                  +----------+----------+                      |
|                                         v                             |                                 |
|                              +----------------------+                 |                                 |
|                              | Socket.IO Broadcast  | <---------------+                                 |
|                              | (swimmer:data,       |                                                   |
|                              |  swimmer:prediction, |                                                   |
|                              |  swimmer:event,      |                                                   |
|                              |  gamification:update)|                                                   |
|                              +----------+-----------+                                                   |
+-----------------------------------------|---------------------------------------------------------------+
                                          |
                                          | WebSockets (Socket.IO) & REST (Axios)
                                          v
+---------------------------------------------------------------------------------------------------------+
|                                            PRESENTATION TIER                                            |
|                                                                                                         |
|                                React 19 + TypeScript + Vite Dashboard                                   |
|                                                                                                         |
|   - useTelemetry Ref Buffering (throttled 8 Hz flush prevents render thrashing)                         |
|   - Real-time Visualizations: Recharts IMU axes, bilateral symmetry gauges, cadence meters              |
|   - Swimming Intelligence: Live stroke classifier, confidence bar, kinematics event log                 |
|   - Session Manager & Timeline Annotator: Ground-truth dataset export for ML training                  |
|   - Gemini AI Performance: Biomechanical coaching, energy system breakdown, drill prescription          |
|   - Gamification & Milestones: Autonomous XP leveling curve, PR trackers, achievement badges            |
+---------------------------------------------------------------------------------------------------------+
```

---

## 2. Ingestion Pipeline & Protected Contracts

### 2.1 Communication Contracts
The backend strictly adheres to three immutable MQTT integration contracts with edge firmware:

| Stream ID | MQTT Topic | Ingestion Rate | Primary Payload Fields |
|:---|:---|:---|:---|
| **Contract 1** | `swimmer/1/data` | 1 Hz | `hr`, `spo2`, `br`, `fatigue`, `velocity`, `distance`, `lap`, `stroke_type`, `imu{ax..gz}` |
| **Contract 2** | `swimmer/2/left/imu`<br>`swimmer/2/right/imu` | 50 Hz each (~100 Hz total) | `swimmer_id`, `node_id`, `side`, `seq`, `timestamp_ms`, `ax_g`, `ay_g`, `az_g`, `gx_dps`, `gy_dps`, `gz_dps`, `accel_magnitude_g` |
| **Contract 3** | `swimmer/2/processed` | ~50 Hz | `pair_id`, `left_accel_mag`, `right_accel_mag`, `accel_symmetry_ratio`, `gyro_symmetry_ratio`, `arrival_delta_ms` |

### 2.2 Zod Validation & Schema Extensibility
Incoming JSON payloads are validated using Zod with `.passthrough()` configured. This guarantees that:
1. Payloads lacking mandatory fields or with corrupted datatypes are safely dropped and recorded in rejection counters.
2. Future hardware or edge firmware updates can introduce additive fields without breaking the ingestion pipeline.

### 2.3 High-Throughput Batch Persistence
At 151 packets per second, individual database writes saturate disk I/O and lock MongoDB connections.
- **Queueing:** `telemetryBatcher.js` receives validated documents in an in-memory queue.
- **Periodic Bulk Insert:** Every 500 ms, up to 250 documents are written using MongoDB `insertMany({ ordered: false })`.
- **Backpressure Protection:** If the queue reaches 5,000 entries (due to database latency or network partitions), incoming writes are dropped from the head of the queue with diagnostics logged, preventing Node.js heap exhaustion.

---

## 3. Real-Time Machine Learning Architecture

```
   Dual 50 Hz IMU Telemetry (Left & Right Wrist)
                      |
                      v
       InferenceService Circular Buffer (128 samples / 2.56 s)
                      | (Stride: 25 samples / 500 ms)
                      v
           Node.js -> Python Worker (JSON over stdin)
                      |
                      v
      Butterworth Low-Pass Filter (4th-order, 5 Hz cutoff)
                      |
                      v
      42 Biomechanical Feature Vector Extraction
                      |
                      v
          ONNX Runtime (Stroke Classifier)
                      |
                      v
       Rolling 3-Window Temporal Majority Smoothing
                      |
                      v
           Python Worker -> Node.js (JSON over stdout)
                      |
                      v
          Socket.IO Broadcast: `swimmer:prediction`
```

### 3.1 Feature Representation (42 Biomechanical Features)
Features are calculated over sliding 128-sample windows (2.56 seconds at 50 Hz):
- **Per-Side Time-Domain (16 features per side = 32 total):**
  - Mean, standard deviation, peak-to-peak amplitude for each of the 3 accelerometer axes ($a_x, a_y, a_z$) and gyro $g_z$.
  - Acceleration magnitude mean, standard deviation, and peak-to-peak.
  - Gyroscope magnitude mean.
- **Bilateral Cross-Correlations & Symmetry (10 features):**
  - Zero-lag normalized cross-correlation between left and right acceleration magnitudes ($r_{\text{bilateral}}$).
  - Cross-correlation between left and right yaw rate ($g_z$).
  - Mean bilateral acceleration symmetry ratio $\mu(\min(L, R) / \max(L, R))$.
  - Bilateral acceleration magnitude difference $|\mu_L - \mu_R|$.
  - Bilateral gyro magnitude difference $|\mu_{gL} - \mu_{gR}|$.
  - Dominant frequency components and spectral energy via Fast Fourier Transform (FFT).

### 3.2 Latency Benchmark
- **ONNX Model Inference Latency:** **22.11 µs** (0.022 ms) per window.
- **IPC Roundtrip Latency (Node <-> Python via Stdio):** **< 0.8 ms**.
- **Total Pipeline Latency:** **< 2.5 ms** from packet arrival to Socket.IO emission.
- **CPU Overhead:** **< 0.2%** of a modern CPU core at 2 Hz evaluation frequency.

---

## 4. Kinematics & Event Detection Architecture

The server-side `kinematicsService.js` processes telemetry continuously to extract physical swimming events:

1. **Stroke Cycle Counting:**
   - Evaluates arm acceleration magnitude with a dynamic threshold ($> 1.35g$).
   - Enforces a 550 ms refractory lockout period, preventing double-counting within a single stroke arm cycle (capping maximum cadence at 120 SPM).
   - Computes rolling stroke rate (SPM) using instantaneous peak intervals.

2. **Turn Candidate Detection:**
   - Detects rapid body rotation via gyroscope yaw/roll angular velocity ($> 260^\circ/\text{s}$).
   - Enforces a 9.0-second lockout period preventing false positives caused by wall push-offs and underwater glide oscillations.

3. **Hybrid Distance & Velocity Estimation:**
   - Calculates distance as $d = \text{laps} \times \text{poolLength} + \text{intraLapDistance}$.
   - Integrates session pool length (e.g. 25m or 50m).
   - All distance and velocity values are strictly tagged with `isEstimate: true` to preserve data integrity.

---

## 5. Gemini AI Performance Analysis Pipeline

```
  Completed Session Metrics (MongoDB)
  - Distance, Laps, Stroke Rate, Symmetry, Velocity, Heart Rate
                      |
                      v
           geminiService.js (Backend)
                      |
        +-------------+-------------+
        |                           |
  (GEMINI_API_KEY set)        (Offline Fallback)
        |                           |
        v                           v
  Google Gen AI SDK           Deterministic Empirical
  (gemini-2.5-flash)          Biomechanical Engine
        |                           |
        +-------------+-------------+
                      |
                      v
       Zod Schema Enforcement (`aiAnalysisSchema`)
                      |
                      v
        Cached to MongoDB Session Document
                      |
                      v
      Rendered in AIPerformance.tsx Frontend
```

- **Separation of Concerns:** The ML system detects sensor kinematics; Gemini explains validated metrics in clear sports coaching prose. Gemini is strictly prohibited from inventing or hallucinating physical performance numbers.
- **Resilience:** The built-in empirical sports analytics engine provides instant, comprehensive biomechanics evaluations even when offline or without an active API key.

---

## 6. Frontend State & Render Throttling

To prevent high-frequency (150+ Hz) WebSocket traffic from causing React render thrashing:
- `useTelemetry.ts` buffers incoming Socket.IO events into mutable JavaScript references (`useRef`).
- An 8 Hz throttled animation frame interval flushes buffered data to React state.
- Component re-renders are capped at 8 FPS for chart time-series, while retaining 100% of the raw packet fidelity in memory for zoom windows and CSV export.
