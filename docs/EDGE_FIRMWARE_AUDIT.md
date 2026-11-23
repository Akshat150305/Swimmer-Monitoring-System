# Edge and Firmware Technical Audit Report

**Audit Date:** November 24, 2026  
**Status:** Read-Only Audit Complete  
**Scope:** `edge_rpi/` and `firmware/` (Protected Reference Code)

---

## 1. Hardware and Node Inventory

| Node Identifier | Physical Device & Sensors | Interfaces & Pinout | Primary Topic | Sampling & Publish Rate |
| :--- | :--- | :--- | :--- | :--- |
| **Swimmer 2 Left** | ESP32-C6 / ESP32 + MPU6050 6-DOF IMU | I2C (SDA=GPIO6, SCL=GPIO7, 100 kHz), WiFi STA | `swimmer/2/left/imu` | Sample: 100 Hz (10 ms)<br>Publish: 50 Hz (every 2nd sample) |
| **Swimmer 2 Right** | ESP32-C6 / ESP32 + MPU6050 6-DOF IMU | I2C (SDA=GPIO6, SCL=GPIO7, 100 kHz), WiFi STA | `swimmer/2/right/imu` | Sample: 100 Hz (10 ms)<br>Publish: 50 Hz (every 2nd sample) |
| **Swimmer 1** | Raspberry Pi Software Simulator (`swimmer1_simulator.py`) | Python process, paho-mqtt TCP | `swimmer/1/data`<br>`swimmer/1/control` (sub) | Publish: 1.0 Hz (1,000 ms) |
| **Edge Gateway / Broker** | Raspberry Pi 4 / 5 (Linux) | Mosquitto MQTT broker (port 1883, auth), local processes | Multiple topics | Broker + Sync Pipeline |

---

## 2. True Payload Schemas from Source

### 2.1 Swimmer 1 Simulated Telemetry (`swimmer/1/data`)
*Source:* `edge_rpi/simulation/swimmer1/swimmer1_simulator.py:198-216`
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
- **Control Topic:** `swimmer/1/control` accepts UTF-8 commands: `START`, `STOP`, `RESET`, `FREESTYLE`, `BUTTERFLY`, `BREASTSTROKE`, `BACKSTROKE`.
- **Units:** HR (BPM), SpO2 (%), BR (breaths/min), Fatigue (0.0–1.0), Velocity (m/s), Distance (meters), Lap/Length (integer), Timestamp (ms from sim start), Accel (g), Gyro (deg/s).

### 2.2 Swimmer 2 Raw IMU Stream (`swimmer/2/left/imu` & `swimmer/2/right/imu`)
*Source:* `firmware/Swimmer2_Left_IMU_MQTT/Swimmer2_Left_IMU_MQTT.ino:356-376` and `firmware/Swimmer2_Right_IMU_MQTT/Swimmer2_Right_IMU_MQTT.ino:359-379`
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
- **Fields:**
  - `swimmer_id`: Integer (`2`)
  - `node_id`: String (`"left"` or `"right"`)
  - `side`: String (`"left"` or `"right"`)
  - `seq`: Incrementing 32-bit integer (counts attempted published packets)
  - `timestamp_ms`: ESP `millis()` uptime (drifts independently per node)
  - `ax_g`, `ay_g`, `az_g`: Acceleration in units of $g$ (calibrated on device)
  - `gx_raw_dps`, `gy_raw_dps`, `gz_raw_dps`: Uncalibrated gyroscope in $\text{deg/s}$
  - `gx_dps`, `gy_dps`, `gz_dps`: Gyroscope in $\text{deg/s}$ after zero-rate startup bias subtraction
  - `accel_magnitude_g`: $\sqrt{a_x^2 + a_y^2 + a_z^2}$ in $g$

### 2.3 Swimmer 2 Bilateral Processed Stream (`swimmer/2/processed`)
*Source:* `edge_rpi/processing/swimmer2/synchronizer.py:225-238` published by `imu_receiver_v2.py:385-400`
```json
{
  "swimmer_id": 2,
  "data_type": "bilateral_processed",
  "left_source": "real",
  "right_source": "real",
  "left_session_id": "8a3e7b1a-...",
  "right_session_id": "9c4f2e3d-...",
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

---

## 3. Bilateral Pairing and Synchronization Mechanics

### 3.1 Arrival Time vs. Device Time
In `edge_rpi/processing/swimmer2/synchronizer.py`, pairing is based strictly on **Pi arrival time (`receive_monotonic_ns`)**, recorded in `imu_receiver_v2.py:464` via `time.monotonic_ns()`.
- **Why device `timestamp_ms` is NOT used for pairing:** Each ESP runs its own independent crystal oscillator and counts `millis()` from boot. There is no inter-node hardware synchronization (no shared PPS wire, no PTP/NTP on ESP). Boot offsets and clock drift make direct subtraction of `timestamp_ms` across nodes invalid.

### 3.2 Synchronization Tolerance (`sync_tolerance_ms`)
- Defined in `edge_rpi/config/system_config.json:36` and `synchronizer.py:7` as `10 ms` ($10,000,000 \text{ ns}$).
- Two packets (left and right) are eligible for pairing if:
  $$|t_{\text{left, mono}} - t_{\text{right, mono}}| \le 10,000,000 \text{ ns}$$
- The greedy matcher `match_available()` searches pending buffers for the pair minimizing $\Delta t$.

### 3.3 Loss, Out-of-Order, and Expiration Handling
- `expire_old_packets()` checks whether any buffered packet has an arrival timestamp older than `opposite_latest - tolerance_ns`. If so, it is popped and recorded in `swimmer2_unmatched.csv` with reason `"no_partner_within_tolerance"`.
- When an ESP reboots (detected in `imu_receiver_v2.py:291` when `device_time_diff < -1000` ms and `sequence_diff < 0`), pending synchronizer buffers are flushed to unmatched with reason `"session_change"`.

---

## 4. Calibration and Bias Correction

### Gyroscope Bias Subtraction
- Firmware (`Swimmer2_Left_IMU_MQTT.ino:112-156` and `Swimmer2_Right_IMU_MQTT.ino:152-198`):
  - At startup, the sensor must be kept motionless during `calibrateGyroscope()`.
  - Takes 300 samples (Left) or 500 samples (Right) at 10 ms intervals.
  - Computes `gyroBiasX`, `gyroBiasY`, `gyroBiasZ` in $\text{deg/s}$.
  - During acquisition: `gx = gxRaw - gyroBiasX`, etc.
  - Both raw values (`gx_raw_dps`) and corrected values (`gx_dps`) are transmitted in the MQTT payload.

### Accelerometer Calibration
- Left node applies bias and scale corrections:
  $$\text{ACCEL\_BIAS} = (0.0224, -0.0118, -0.2210) \text{ g}, \quad \text{ACCEL\_SCALE} = (0.9868, 0.9773, 1.0109)$$
- Right node applies estimated 6-orientation bias offsets:
  $$\text{accelBias} = (0.05229, 0.01020, -0.07910) \text{ g}$$

---

## 5. Session ID Mechanics

Why do `left_session_id` and `right_session_id` differ?
- `imu_receiver_v2.py:163` generates a unique UUID (`uuid.uuid4()`) independently for each node (`left` and `right`) upon receiver startup.
- If a node reboots during streaming, its UUID is regenerated while the other node retains its session UUID.
- Thus, `left_session_id` and `right_session_id` track physical device power-cycles, not user swimming sessions.

---

## 6. Edge Script Comparison: V1 vs. V2

| Feature / Capability | `imu_receiver.py` (V1) | `imu_receiver_v2.py` (V2 - ACTIVE) |
| :--- | :--- | :--- |
| **Log Output File** | `swimmer2_imu.csv` | `swimmer2_imu_v2.csv` |
| **Pi Arrival Clock** | Not logged | `receive_monotonic_ns` (nanoseconds) |
| **Session Tracking** | Not tracked | UUID per node, tracks ESP32 reboot events |
| **Timing Diagnostics** | None | `sequence_diff`, `device_time_diff_ms`, `sequence_anomaly`, `out_of_order`, `duplicate` |
| **Bilateral Synchronizer** | **Not integrated** | **Integrated** (`from synchronizer import create_synchronizer`) |
| **Processed Publishing** | **No** | **Yes** (publishes `swimmer/2/processed` via MQTT) |

*Conclusion:* **`imu_receiver_v2.py` is the current, active production script on the Raspberry Pi.**

---

## 7. CSV Logging Infrastructure on Edge

Written to `/home/<user>/Swimmer_Monitoring_System/raspberry_pi/logs/` on the Pi:
1. `swimmer2_imu_v2.csv`: Raw incoming IMU packets with arrival clocks, sequence diffs, anomaly flags, and 6-axis data.
2. `swimmer2_synchronized.csv`: Paired packets containing both left and right 6-axis data aligned by arrival time.
3. `swimmer2_processed.csv`: Derived bilateral metrics (magnitudes, symmetry ratios, differences, arrival deltas).
4. `swimmer2_unmatched.csv`: Unpaired packets logged with reason codes (`no_partner_within_tolerance`, `session_change`, `receiver_shutdown`).
5. `swimmer2_receiver_v2.log`: Rotating application debug and status log.

---

## 8. Cross-Layer Mismatch Table

| Layer | `swimmer/2/left/imu` & `swimmer/2/right/imu` | `swimmer/2/processed` |
| :--- | :--- | :--- |
| **Firmware (`.ino`)** | Emits `gx_raw_dps`, `gy_raw_dps`, `gz_raw_dps`, `gx_dps`, `gy_dps`, `gz_dps` | N/A (produced on Pi) |
| **Pi Edge (`imu_receiver_v2.py`)** | Validates all fields including `_raw_dps` | Produces `left_source: "real"`, `right_source: "real"`, session IDs |
| **Backend (`SwimmerData.js`)** | Saves raw payload verbatim into `data: Mixed` | Saves raw payload verbatim into `data: Mixed` |
| **Frontend (`telemetry.ts`)** | **Mismatch:** `Swimmer2IMUData` omitted `_raw_dps` fields | Matches `Swimmer2ProcessedData` fields |

---

## 9. Ingestion Load and Backend Performance Impact

- **Swimmer 2 Left:** 50 msgs/sec
- **Swimmer 2 Right:** 50 msgs/sec
- **Swimmer 2 Processed:** Up to 50 msgs/sec
- **Swimmer 1 Simulator:** 1 msg/sec
- **Total Ingestion Rate:** **~151 MQTT packets/second**
- **Impact:** In the unbuffered backend, this translates to ~151 individual `SwimmerData.create()` writes per second to MongoDB. Batching writes with a 250–500 ms buffer in Phase 2 is an absolute performance requirement.

---

## 10. ML Readiness for Swimmer 2

- **Sampling Consistency:** 50 Hz publish rate from ESP hardware is adequate for swimming stroke classification.
- **Bilateral Alignment:** 10 ms sync tolerance ensures reliable temporal pairing of left and right arm strokes.
- **Deficiencies:**
  - Zero stroke annotations or activity labels in stream.
  - Telemetry is unlinked to athlete workout sessions.
  - The dataset currently stored on the Pi consists of bench-testing stationary data; in-water data collection is required.
