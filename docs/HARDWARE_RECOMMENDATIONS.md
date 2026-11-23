# Swimmer Monitoring System — Hardware & Edge Engineering Recommendations

This document outlines architectural recommendations and improvements for the ESP8266 sensor firmware and Raspberry Pi edge gateway based on the Phase 0b technical audit. In accordance with Rule 3, the workspace folders `firmware/` and `edge_rpi/` remain reference copies; the recommendations below are intended for the next hardware revision.

---

## 1. Clock Synchronization & Bilateral Timestamping

### 1.1 Current Limitation
In the current ESP firmware (`Swimmer2_Left_IMU_MQTT.ino` and `Swimmer2_Right_IMU_MQTT.ino`):
- Packets transmit device `timestamp_ms` derived from `millis()`.
- Each ESP8266 node boots at a different time, causing `millis()` on the left node to have an arbitrary offset from `millis()` on the right node.
- The Raspberry Pi edge gateway (`synchronizer.py`) attempts to pair left and right samples by comparing Pi arrival times with a **10 ms tolerance window**.
- In aquatic wireless environments, 2.4 GHz Wi-Fi jitter frequently exceeds 15–40 ms due to packet retries and aquatic multipath interference. As a result, genuine bilateral stroke pairs are dropped, and false pairs are mismatched.

### 1.2 Proposed Solutions
1. **SNTP Time Synchronization on Boot:**
   - Since the ESP8266 connects to a local Wi-Fi router, configure SNTP synchronization immediately after Wi-Fi association:
     ```cpp
     configTime(0, 0, "pool.ntp.org", "time.nist.gov");
     ```
   - Transmit epoch milliseconds (`timestamp_epoch_ms` as `uint64_t`) in the MQTT payload instead of relative `millis()`.
2. **Edge Broadcast Beacon / ESP-NOW Sync:**
   - Have the Raspberry Pi broadcast a lightweight UDP beacon every 1,000 ms containing the master gateway timestamp. Nodes adjust an internal clock offset $\Delta t_{\text{clock}}$ based on the beacon.
3. **Backend Clock-Offset Estimation:**
   - In Phase 2/4/8 of this system, the backend was designed to ingest raw per-side streams (`seq`, `timestamp_ms`, and `receivedAt`) directly, bypassing edge pairing dependencies for offline ML alignment.

---

## 2. Sensor Sampling, Filter Bandwidth & Aliasing

### 2.1 Current Limitation
- MPU6050 sample rate divider is configured to 100 Hz (`SMPLRT_DIV = 9` with 1 kHz internal gyro clock).
- Loop publishes telemetry every 20 ms (50 Hz transmission rate).
- Digital Low Pass Filter (DLPF) configuration register `0x1A` is set to `0x03`, giving:
  - Accelerometer bandwidth: **44 Hz**
  - Gyroscope bandwidth: **42 Hz**
- **Nyquist-Shannon Violation:** At a 50 Hz published rate, the Nyquist frequency is $f_N = 25\text{ Hz}$. Because the hardware DLPF allows frequencies up to 44 Hz, high-frequency mechanical vibration (such as water impact during hand entry) between 25 Hz and 44 Hz folds back (aliases) into the 0–25 Hz passband, corrupting stroke cycle detection.

### 2.2 Proposed Solution
1. **Adjust MPU6050 DLPF Register:**
   - Set DLPF register `0x1A` to `0x04` (21 Hz bandwidth) or `0x05` (10 Hz bandwidth). Human arm stroke cycles occur in the 0.3 Hz to 1.5 Hz range, with high harmonics remaining well below 10 Hz.
   - Alternatively, sample the MPU6050 FIFO buffer at 200 Hz, apply a 4-tap boxcar or cascaded integrator-comb (CIC) low-pass filter in microcontroller RAM, and decimate to 50 Hz.

---

## 3. Aquatic RF Attenuation & Burst Submersion Buffering

### 3.1 Current Limitation
- Liquid water attenuates 2.4 GHz RF signals by approximately **20 dB per centimetre**.
- During the underwater pull and push phases (which typically last 0.8–1.4 seconds per stroke cycle), the swimmer's wrist is submerged 20–60 cm below the surface.
- In this submerged state, direct 2.4 GHz Wi-Fi transmissions to an access point fail, leading to burst packet loss or TCP/MQTT socket timeouts.

### 3.2 Proposed Solutions
1. **Microcontroller Ring Buffer (Submersion Store-and-Forward):**
   - Allocate a 200-sample circular ring buffer in ESP8266 RAM (~6 KB).
   - When MQTT socket transmission fails during submersion, accumulate samples in RAM.
   - When the wrist surfaces during the over-water recovery phase, burst-publish queued packets with their original device timestamps.
2. **Alternative Physical Layers:**
   - **Sub-GHz RF:** Frequencies in the 433 MHz, 868 MHz, or 915 MHz bands (e.g., CC1101 or SX1276) experience substantially lower attenuation in water than 2.4 GHz.
   - **Bluetooth 5.0 Coded PHY (Long Range):** Offers superior link budget and automated burst reconnection compared to full Wi-Fi stack reconnections.

---

## 4. Power Management & Battery Telemetry

### 4.1 Current Limitation
- ESP8266 nodes operate in continuous Wi-Fi transmit mode with no low-power sleep modes. Power consumption is ~70–80 mA at 3.3V, draining a compact 300 mAh LiPo battery in under 3.5 hours.
- Telemetry payloads currently contain no battery voltage or state-of-charge indicators.

### 4.2 Proposed Solutions
1. **Battery Voltage Divider:**
   - Connect a high-impedance voltage divider (e.g., two 100k $\Omega$ precision resistors) from the LiPo positive terminal to pin `A0` (ESP8266 ADC input, 0–1.0V range).
   - Append `battery_mv` and `battery_pct` to the MQTT telemetry payload.
2. **Microcontroller Upgrade:**
   - Migrate from ESP8266 to an **ESP32-S3** or **nRF52840**:
     - Up to 70% lower active current consumption.
     - Integrated hardware floating-point unit (FPU) enabling on-device Madgwick / Mahony quaternion sensor fusion.
     - Integrated Bluetooth Low Energy (BLE 5.2).

---

## 5. Physical Enclosure & Ingress Protection (IP68)

1. **Hermetic Enclosure:**
   - 3D-printed SLA resin or molded TPU housing sealed with silicone gaskets or potting resin.
2. **Wireless Charging:**
   - Integrate a standard Qi wireless inductive receiver coil (5V 500mA) to eliminate external USB ports or mechanical charging pins subject to pool chlorine corrosion.
3. **Power Switching:**
   - Utilize an internal magnetic reed switch or Hall-effect sensor actuated by an external magnet, avoiding physical mechanical buttons that require dynamic waterproof seals.
