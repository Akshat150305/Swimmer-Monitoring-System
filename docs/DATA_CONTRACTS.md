# Data Contracts: Swimmer Monitoring System

**Version:** 1.0.0 (Protected Integration Contracts)  
**Status:** FROZEN — MANDATORY FOR ALL CLIENTS AND SERVERS

The network topics and JSON payload contracts defined in this document represent the integration boundary between microcontroller firmware (ESP32), edge gateway services (Raspberry Pi), the ingestion backend (Node.js), and client dashboards (React/Vite).

Per Rule 2 of the project specification, **these contracts must not be modified or renamed.** Additive changes (optional fields) must remain backward-compatible.

---

## 1. Network Topology and Protocols

```
┌─────────────────────────┐          ┌─────────────────────────┐
│ Swimmer 2 Left Node     │          │ Swimmer 2 Right Node    │
│ ESP32-C6 + MPU6050      │          │ ESP32-C6 + MPU6050      │
└────────────┬────────────┘          └────────────┬────────────┘
             │                                    │
             │ MQTT: swimmer/2/left/imu (50 Hz)   │ MQTT: swimmer/2/right/imu (50 Hz)
             ▼                                    ▼
┌──────────────────────────────────────────────────────────────┐
│ Raspberry Pi Gateway (Mosquitto Broker TCP 1883)             │
│                                                              │
│  - imu_receiver_v2.py (Logs swimmer2_imu_v2.csv)             │
│  - synchronizer.py (Pairs within 10 ms monotonic tolerance)  │
│  - swimmer1_simulator.py (Publishes swimmer/1/data @ 1 Hz)   │
└──────────────────────────────┬───────────────────────────────┘
                               │
                               │ MQTT: swimmer/2/processed (up to 50 Hz)
                               │ MQTT: swimmer/1/data (1 Hz)
                               ▼
┌──────────────────────────────────────────────────────────────┐
│ Ingestion Backend (Node.js / Express / Socket.IO)            │
│                                                              │
│  - mqttService.js (Subscribes to 4 topics, buffers writes)   │
│  - MongoDB (Persists to SwimmerData collection)              │
└──────────────────────────────┬───────────────────────────────┘
                               │
                               │ WebSocket: swimmer:data (JSON broadcast)
                               ▼
┌──────────────────────────────────────────────────────────────┐
│ Dashboard Clients (React 19 / Vite / Recharts)               │
└──────────────────────────────────────────────────────────────┘
```

---

## 2. Protected MQTT Topics

| Topic | Publisher | QoS | Rate | Description |
| :--- | :--- | :--- | :--- | :--- |
| `swimmer/1/data` | Pi (`swimmer1_simulator.py`) | 1 | 1.0 Hz | Simulated physiological & single-IMU telemetry |
| `swimmer/1/control` | Ingestion Backend / Dashboard | 1 | Event | Commands to control simulator (`START`, `STOP`, `RESET`, stroke types) |
| `swimmer/2/left/imu` | Left ESP32 Node | 1 | 50.0 Hz | Raw 6-axis IMU packet from Left wrist node |
| `swimmer/2/right/imu` | Right ESP32 Node | 1 | 50.0 Hz | Raw 6-axis IMU packet from Right wrist node |
| `swimmer/2/processed` | Pi (`imu_receiver_v2.py`) | 1 | Up to 50 Hz | Bilateral paired metrics and symmetry calculations |

---

## 3. Payload Schemas

### 3.1 Contract 1: `swimmer/1/data`
Simulated physiological and kinematics data.

```json
{
  "id": 1,
  "status": "swimming",
  "stroke_type": "freestyle",
  "hr": 142.5,
  "spo2": 97.8,
  "br": 26.4,
  "fatigue": 0.3541,
  "velocity": 1.281,
  "distance": 145.234,
  "lap": 2,
  "length": 2,
  "timestamp": 115200,
  "alert": "normal",
  "imu": {
    "ax": 0.2312,
    "ay": -0.1142,
    "az": 1.0543,
    "gx": 14.231,
    "gy": -6.124,
    "gz": 5.412
  }
}
```

#### Field Specifications:
- `id` (integer, required): Constant `1`.
- `status` (string, required): `"swimming"` or `"stopped"`.
- `stroke_type` (string, required): `"freestyle"`, `"butterfly"`, `"breaststroke"`, or `"backstroke"`.
- `hr` (number, required): Heart rate in BPM (typically 60.0–200.0).
- `spo2` (number, required): Blood oxygen saturation percentage (typically 90.0–100.0).
- `br` (number, required): Breathing rate in breaths per minute (typically 10.0–40.0).
- `fatigue` (number, required): Normalized fatigue metric (0.0000 to 1.0000).
- `velocity` (number, required): Simulated swimming velocity in meters per second ($\text{m/s}$).
- `distance` (number, required): Accumulated distance in meters ($\text{m}$).
- `lap` (integer, required): Number of completed pool laps/lengths.
- `length` (integer, required): Synonym for `lap`.
- `timestamp` (integer, required): Milliseconds elapsed since simulation start.
- `alert` (string, required): Safety condition (`"normal"` or `"warning"`).
- `imu` (object, required):
  - `ax`, `ay`, `az` (number): 3-axis acceleration in units of $g$.
  - `gx`, `gy`, `gz` (number): 3-axis angular velocity in $\text{deg/s}$.

---

### 3.2 Contract 2: `swimmer/2/left/imu` and `swimmer/2/right/imu`
Raw 6-axis inertial motion telemetry published by Left and Right ESP32 nodes.

```json
{
  "swimmer_id": 2,
  "node_id": "left",
  "side": "left",
  "seq": 1042,
  "timestamp_ms": 124560,
  "ax_g": 0.0521,
  "ay_g": -0.1142,
  "az_g": 0.9983,
  "gx_raw_dps": 12.4312,
  "gy_raw_dps": -4.2154,
  "gz_raw_dps": 85.1245,
  "gx_dps": 12.1000,
  "gy_dps": -4.1000,
  "gz_dps": 85.0000,
  "accel_magnitude_g": 1.0062
}
```

#### Field Specifications:
- `swimmer_id` (integer, required): Constant `2`.
- `node_id` (string, required): `"left"` on left topic; `"right"` on right topic.
- `side` (string, required): Identical to `node_id`.
- `seq` (integer, required): Unsigned 32-bit sequence counter incremented on each published packet.
- `timestamp_ms` (integer, required): Device uptime from ESP `millis()` in milliseconds.
- `ax_g`, `ay_g`, `az_g` (number, required): Linear acceleration along X, Y, Z axes in units of $g$ ($1\text{ g} = 9.80665\text{ m/s}^2$).
- `gx_raw_dps`, `gy_raw_dps`, `gz_raw_dps` (number, optional/additive): Uncalibrated angular velocity in degrees per second ($\text{deg/s}$).
- `gx_dps`, `gy_dps`, `gz_dps` (number, required): Angular velocity along X, Y, Z axes in $\text{deg/s}$ after zero-rate startup bias subtraction.
- `accel_magnitude_g` (number, required): Euclidean norm $\sqrt{a_x^2 + a_y^2 + a_z^2}$ in units of $g$.

---

### 3.3 Contract 3: `swimmer/2/processed`
Bilateral paired telemetry produced by the Raspberry Pi synchronizer.

```json
{
  "swimmer_id": 2,
  "data_type": "bilateral_processed",
  "left_source": "real",
  "right_source": "real",
  "left_session_id": "8a3e7b1a-2938-4e89-b827-047b1e42a98f",
  "right_session_id": "9c4f2e3d-1847-4f92-a173-95c8e317b204",
  "left_seq": 1042,
  "right_seq": 1041,
  "left_timestamp_ms": 124560,
  "right_timestamp_ms": 124555,
  "pair_id": 521,
  "arrival_delta_ms": 4.25,
  "left_accel_magnitude_g": 1.0062,
  "right_accel_magnitude_g": 0.9854,
  "mean_accel_magnitude_g": 0.9958,
  "accel_magnitude_difference_g": 0.0208,
  "left_gyro_magnitude_dps": 86.12,
  "right_gyro_magnitude_dps": 82.41,
  "mean_gyro_magnitude_dps": 84.265,
  "gyro_magnitude_difference_dps": 3.71,
  "accel_symmetry_ratio": 0.9793,
  "gyro_symmetry_ratio": 0.9569
}
```

#### Field Specifications:
- `swimmer_id` (integer, required): Constant `2`.
- `data_type` (string, required): Constant `"bilateral_processed"`.
- `left_source` / `right_source` (string, required): `"real"` or `"simulated"`.
- `left_session_id` / `right_session_id` (string, required): UUID generated by the Pi edge receiver tracking node boot lifecycle.
- `left_seq` / `right_seq` (integer, required): Sequence numbers from the respective left and right nodes.
- `left_timestamp_ms` / `right_timestamp_ms` (integer, required): ESP device uptimes.
- `pair_id` (integer, required): Incrementing 32-bit counter assigned to successfully synchronized pairs.
- `arrival_delta_ms` (number, required): Absolute difference in milliseconds between the Pi's monotonic arrival timestamps ($|t_{\text{left, mono}} - t_{\text{right, mono}}| / 10^6$).
- `left_accel_magnitude_g`, `right_accel_magnitude_g`, `mean_accel_magnitude_g`, `accel_magnitude_difference_g` (number, required): Acceleration magnitude metrics in $g$.
- `left_gyro_magnitude_dps`, `right_gyro_magnitude_dps`, `mean_gyro_magnitude_dps`, `gyro_magnitude_difference_dps` (number, required): Gyroscope magnitude metrics in $\text{deg/s}$.
- `accel_symmetry_ratio` (number, required): Ratio $\min(a_L, a_R) / \max(a_L, a_R)$ bounded between 0.0000 and 1.0000.
- `gyro_symmetry_ratio` (number, required): Ratio $\min(g_L, g_R) / \max(g_L, g_R)$ bounded between 0.0000 and 1.0000.

---

## 4. Protected WebSocket Event: `swimmer:data`

All clients connected via Socket.IO receive this broadcast event whenever a valid MQTT message is processed by the ingestion backend.

```json
{
  "swimmerId": 2,
  "dataType": "bilateral_processed",
  "topic": "swimmer/2/processed",
  "receivedAt": "2026-11-24T03:50:00.123Z",
  "data": { /* Schema matching Contract 1, 2, or 3 */ }
}
```

#### Envelope Fields:
- `swimmerId` (integer, required): `1` or `2`.
- `dataType` (string, required): `"simulated"` (for swimmer 1), `"left_imu"`, `"right_imu"`, or `"bilateral_processed"`.
- `topic` (string, required): The original MQTT topic string.
- `receivedAt` (string, required): ISO 8601 UTC timestamp recorded by the backend upon packet reception.
- `data` (object, required): Full unaltered payload matching Contract 1, 2, or 3.

---

## 5. Additive Contracts (New in Phase 2 & Phase 8)

The following topics/events are additive extensions that do not alter the protected contracts above:
- **`swimmer:quality` (Socket.IO Event):** Emits server-side data-quality metrics (packet rates, drops, out-of-order count, arrival skew).
- **`swimmer:prediction` (Socket.IO Event):** Emits ML inference predictions (stroke classification, activity state, confidence).
