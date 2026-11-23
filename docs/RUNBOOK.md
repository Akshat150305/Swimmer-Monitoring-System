# Operational Runbook: Swimmer Monitoring System

**Version:** 1.0.0  
**Target Systems:** Windows (Backend & Frontend), Linux / Raspberry Pi (MQTT Broker & Edge Scripts)

---

## 1. Quick Start Guide

### 1.1 Prerequisites
- **Node.js:** v20+ (Tested on v24.15.0)
- **npm:** v10+ (Tested on 11.12.1)
- **MongoDB:** Community Server running locally on `127.0.0.1:27017` or Atlas cluster URI
- **MQTT Broker:** Mosquitto running on Raspberry Pi or locally (`127.0.0.1:1883`)

### 1.2 Configuration
1. **Backend Environment:**
   Copy `backend/.env.example` to `backend/.env` and update values:
   ```bash
   PORT=3000
   MONGODB_URI=mongodb://127.0.0.1:27017/swimmer_monitoring
   MQTT_HOST=127.0.0.1
   MQTT_PORT=1883
   MQTT_USERNAME=swimmer
   MQTT_PASSWORD=your_mqtt_password_here
   CORS_ORIGIN=http://localhost:5173
   ```
2. **Frontend Environment:**
   Copy `frontend/.env.example` to `frontend/.env`:
   ```bash
   VITE_API_URL=http://localhost:3000
   ```

---

## 2. Running Services

### 2.0 Local MQTT Broker (Zero-Config Dev Broker)
If you do not have Mosquitto or Docker installed on your development machine, start the built-in embedded MQTT broker:
```powershell
node tools/broker/broker.js
# or
npm --prefix backend run broker
```
This starts an in-memory MQTT broker at `mqtt://127.0.0.1:1883`, ready to accept connections from the backend ingestion service, the dev replay tool, and physical ESP nodes.

### 2.1 Backend Ingestion Service
```powershell
cd backend
npm run dev    # Starts with nodemon on port 3000
# or
npm start      # Production start
```
Health Check:
```bash
curl http://localhost:3000/api/health
```

### 2.2 Frontend Dashboard
```powershell
cd frontend
npm run dev    # Starts Vite dev server at http://localhost:5173
```
Production Build & Preview:
```powershell
cd frontend
npm run build  # Builds TypeScript & Vite assets into dist/
npm run preview
```

---

## 3. Development Replay Tool (`tools/replay/`)

When physical microcontrollers or Raspberry Pi edge scripts are not available, use the Dev Replay Tool to stream synthetic packets that exactly match the true hardware contracts.

### 3.1 Basic Playback (50 Hz, 30 seconds)
```powershell
$env:NODE_PATH="backend/node_modules"
node tools/replay/replay.js --duration 30 --rate 50
```

### 3.2 High-Throughput Load Test (100 Hz per side, 60 seconds)
```powershell
$env:NODE_PATH="backend/node_modules"
node tools/replay/replay.js --duration 60 --rate 100
```

### 3.3 Network Impairment Simulation (Loss, Jitter, Duplicates)
```powershell
$env:NODE_PATH="backend/node_modules"
node tools/replay/replay.js --duration 60 --rate 50 --loss 5 --jitter 15 --duplicates 2 --reorder 2
```

### 3.4 CLI Options Reference:
| Option | Default | Description |
| :--- | :--- | :--- |
| `--rate <hz>` | 50 | Sampling/publish rate per IMU sensor |
| `--duration <sec>` | 30 | Playback duration in seconds (0 = infinite) |
| `--loss <pct>` | 0 | Simulated packet loss percentage (0–100) |
| `--jitter <ms>` | 0 | Maximum random timing jitter in ms |
| `--duplicates <pct>` | 0 | Percentage of packets duplicated |
| `--reorder <pct>` | 0 | Percentage of packets delivered out of sequence |
| `--host <host>` | 127.0.0.1 | Target MQTT broker hostname or IP |
| `--port <port>` | 1883 | Target MQTT broker port |
| `--username <user>` | swimmer | MQTT username |
| `--password <pass>` | env | MQTT password |

All replay packets are tagged with `_dev_replay: true` to prevent confusion with real swimming recordings.

---

## 4. Raspberry Pi Edge Pipeline Setup (Hardware Reference)

On the Raspberry Pi:
1. Ensure Mosquitto broker is running:
   ```bash
   sudo systemctl status mosquitto
   ```
2. Start the Swimmer 2 Dual-IMU Receiver & Synchronizer:
   ```bash
   export MQTT_PASSWORD="your_mqtt_password"
   cd ~/Swimmer_Monitoring_System/edge_rpi/processing/swimmer2
   python3 imu_receiver_v2.py
   ```
3. Start the Swimmer 1 Simulator:
   ```bash
   export MQTT_PASSWORD="your_mqtt_password"
   cd ~/Swimmer_Monitoring_System/edge_rpi/simulation/swimmer1
   python3 swimmer1_simulator.py
   ```

---

## 5. Machine Learning Pipeline & Inference Service

### 5.1 Python Environment Setup
```powershell
# Create & activate Python virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Install ML dependencies
pip install -r ml/requirements.txt
```

### 5.2 Synthetic Dataset Generation & Preprocessing
```powershell
python -m ml.src.synthetic_generator --sessions 12 --rate 50 --output ml/data/swimmer_dataset.npz
```

### 5.3 Model Training & ONNX Export
```powershell
python -m ml.src.train --data ml/data/swimmer_dataset.npz --model-dir ml/models
```
Outputs:
- `ml/models/stroke_classifier_rf.joblib` (Scikit-Learn Random Forest)
- `ml/models/stroke_classifier.onnx` (ONNX Runtime, opset 14)
- `ml/models/model_metadata.json` (Biomechanical feature definitions & label mapping)

### 5.4 Test Suites Execution
Run all verification test suites:
```powershell
# 1. Backend Integration & Unit Tests (45 tests)
npm --prefix backend test

# 2. Python ML & Preprocessing Pipeline Tests (5 tests)
python -m unittest ml/test/test_ml_pipeline.py

# 3. Frontend Typecheck, Lint, and Production Build
npm --prefix frontend run lint
npm --prefix frontend run build
```

   python3 swimmer1_simulator.py
   ```
Logs will be recorded to `~/Swimmer_Monitoring_System/raspberry_pi/logs/`.
