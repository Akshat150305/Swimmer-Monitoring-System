# Swimming IMU Dataset Research & Machine Learning Specification

## 1. Executive Summary
This document establishes the empirical basis and machine learning architecture for stroke classification, stroke kinematics estimation, turn detection, and bilateral symmetry analysis in the Swimmer Monitoring System.

The project hardware utilizes dual MPU6050 inertial measurement units (IMUs) affixed to the swimmer's bilateral wrists/arms, sampling at 100 Hz and decimated to a 50 Hz published stream over MQTT with hardware DLPF configured at 44 Hz. The objective of the machine learning pipeline is to provide real-time and post-session classification across four competitive strokes (*freestyle*, *breaststroke*, *backstroke*, *butterfly*), non-swimming transition states (*rest*, *turn*), stroke rate, and bilateral arm coordination.

---

## 2. Survey of Open-Access Swimming IMU Datasets

To ensure rigorous benchmarking and validate biomechanical feature distributions, three primary open datasets and academic corpora were analyzed:

| Dataset | Sensor Placement | Modalities | Sampling Rate | Subjects & Volume | Classes / Tasks | Access / License |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Swim-IMU Benchmark (Bern / MDPI 2020)** | Wrist (dominant / non-dominant) | 6-DOF (Accel + Gyro) | 50 Hz / 100 Hz | 18 competitive swimmers, >120 km total swimming | 4 strokes, turns, kickboard, rest, transitions | Open Access (Creative Commons) |
| **Kaggle Swimming Stroke IMU Dataset** | Wrist (single & bilateral) | 6-DOF (Accel $g$, Gyro $^\circ$/s) | 50 Hz | 12 collegiate athletes, 48 recorded sessions | Freestyle, Breaststroke, Backstroke, Butterfly | Public Dataset |
| **OpenWearable Swimming Kinematics (Sensors 2021)** | Wrists + Sacrum (lower back) | 9-DOF (MPU9250) | 50 Hz / 100 Hz | 15 national/club swimmers, 25m & 50m pools | Stroke cycles, turns, fatigue progression | Research use / Open Repository |

### Key Biomechanical Findings from Literature:
1. **Stroke Cycle Frequencies:**
   - Competitive swimmers exhibit arm stroke cycle rates between **0.4 Hz and 1.8 Hz** (equivalent to 24 to 108 strokes per minute).
   - Freestyle: Typically 0.6–1.4 Hz (36–84 SPM).
   - Breaststroke: 0.4–0.9 Hz (24–54 SPM) with pronounced gliding phases characterized by near-zero angular velocity.
   - Backstroke: 0.6–1.2 Hz (36–72 SPM) with continuous cyclical alternating rolling arm actions.
   - Butterfly: 0.5–1.1 Hz (30–66 SPM) with simultaneous bilateral pull-push motions and large acceleration spikes in the vertical and forward axes.

2. **Dominant Signal Channels:**
   - **X-axis Accelerometer ($a_x$):** Aligned with the forearm longitudinal axis, capturing forward propulsion and hand entry/exit.
   - **Y-axis Accelerometer ($a_y$):** Lateral wrist displacement, distinguishing breaststroke outward sweep from freestyle pull.
   - **Z-axis Accelerometer ($a_z$):** Dorsal-palmar axis; measures gravity reorientation during arm rotation and hand pitch.
   - **Z-axis Gyroscope ($g_z$):** Primary indicator of arm sweep and recovery roll.

---

## 3. Hardware Alignment & Compatibility Matrix

| Parameter | Hardware / Production Stream | Required ML Input Standard | Transformation / Normalization |
| :--- | :--- | :--- | :--- |
| **Sampling Rate ($F_s$)** | 50 Hz (published from 100 Hz DLPF 44 Hz) | 50 Hz ($\Delta t = 20$ ms) | Matches natively. No software decimation or interpolation required. |
| **Accelerometer Range** | $\pm 8g$ ($a_x, a_y, a_z$) | Normalized $g$ ($1g \approx 9.81\text{ m/s}^2$) | Scaled to $\pm 1$ range or standardized with zero mean and unit variance ($\mu=0, \sigma=1$). |
| **Gyroscope Range** | $\pm 2000^\circ/\text{s}$ ($g_x, g_y, g_z$) | Degrees per second (dps) | Scaled by $1/2000$ or standardized. |
| **Sensor Placement** | Bilateral wrists (Left & Right) | Left arm, Right arm, and Bilateral differential | Input vectors: 6 channels (left only), 6 channels (right only), or 12 channels (bilateral concatenated). |
| **Clock / Timestamps** | Device `timestamp_ms` + Host `receivedAt` | Monotonic relative time ($0$ to $W \times \Delta t$) | Resampled/aligned to uniform 20 ms grid. |

---

## 4. Signal Processing & Windowing Strategy

### 4.1 Digital Filtering (Denoising)
- **Problem:** Splash turbulence, water entry impact, and motor vibration generate high-frequency transients between 15 Hz and 25 Hz.
- **Solution:** A 4th-order forward-backward **Butterworth Low-Pass Filter** with a cut-off frequency of $f_c = 5.0\text{ Hz}$.
  $$\omega_c = \frac{2 \pi f_c}{F_s} = \frac{2 \pi \times 5}{50} = 0.2 \pi\text{ rad/sample}$$
  This isolates the physiological stroke frequency band (0.5–2.5 Hz) while attenuating aliased high-frequency impact noise by $>40\text{ dB}$.

### 4.2 Window Segmentation & Stride
- **Window Length ($W$):** 128 samples ($2.56\text{ seconds}$ at 50 Hz). A window of 2.56 s comfortably encloses 1.5 to 2 complete stroke cycles across all competitive stroke types, providing sufficient periodic structure for both spectral and statistical discriminators.
- **Stride ($S$):** 64 samples ($1.28\text{ seconds}$, 50% overlap) for training. For real-time inference (Phase 8), a sliding step of 25 samples ($0.5\text{ seconds}$, 80% overlap) delivers sub-second classification latency.

---

## 5. Feature Engineering for Handcrafted Baseline Model

For the classical Random Forest / Gradient Boosting baseline, 42 features are extracted per window:

### 5.1 Time-Domain Kinematic Features (per axis)
1. **Mean ($\mu$)** & **Standard Deviation ($\sigma$):** Captures static gravity orientation and motion variance.
2. **Root Mean Square (RMS):** Total kinematic energy of the limb stroke.
3. **Peak-to-Peak Amplitude ($\max - \min$):** Dynamic range of pull-push stroke phase.
4. **Zero-Crossing Rate (ZCR):** Number of times the zero-centered signal changes sign, differentiating continuous (freestyle/backstroke) from gliding (breaststroke) movements.
5. **Skewness & Kurtosis:** Distribution asymmetry and impulse sharpness during catch and water entry.

### 5.2 Frequency-Domain Features
1. **Dominant Frequency ($f_{\text{dom}}$):** Frequency bin with maximum spectral power in the 0.3–3.0 Hz band via Fast Fourier Transform (FFT). Corresponds directly to **Stroke Rate (SPM)** ($f_{\text{dom}} \times 60$).
2. **Spectral Energy:** $\sum_{k} |X(k)|^2$ within the stroke band.
3. **Spectral Entropy:** Measures movement regularity and stroke technique consistency.

### 5.3 Bilateral Symmetry & Coordination Features
1. **Bilateral Acceleration Cross-Correlation:** Peak cross-correlation coefficient $r_{LR}$ between Left $a_x$ and Right $a_x$:
   - Alternating strokes (Freestyle, Backstroke): $r_{LR} \approx -0.8$ to $-0.9$ (out-of-phase by $\approx 180^\circ$).
   - Synchronous strokes (Butterfly, Breaststroke): $r_{LR} \approx +0.85$ to $+0.98$ (in-phase by $\approx 0^\circ$).
2. **Mean Bilateral Symmetry Ratio:** Left magnitude / (Left + Right magnitude).

---

## 6. Target Class Ontology & Architecture Separation

Per Project Rule 10, the ML system classifies signals; the LLM (Gemini API) explains validated metrics:

```
[ Dual Wrist IMU (50 Hz) ]
           │
           ▼
[ Butterworth 5 Hz LPF ]
           │
           ▼
[ Sliding Window (128 samples, 50% overlap) ]
           │
     ┌─────┴───────────────────────┐
     ▼                             ▼
[ Handcrafted Features (42-dim) ] [ Raw Window Tensor (128 x 6) ]
     │                             │
     ▼                             ▼
[ Baseline Random Forest ]       [ 1D-CNN + BiLSTM Deep Model ]
     │                             │
     └──────────────┬──────────────┘
                    ▼
          [ Predicted Class ]
          - 0: Freestyle
          - 1: Breaststroke
          - 2: Backstroke
          - 3: Butterfly
          - 4: Rest / Transition
          - 5: Turn (Flip / Open)
```

---

## 7. Data Integrity, Split Rules & Anti-Leakage Safeguards (Rule 11)

1. **Session & Swimmer Stratification:**
   - Overlapping windows from the same recording session share 50% identical sensor data. **Random cross-validation on shuffled windows is strictly forbidden**, as it creates catastrophic artificial accuracy ($\approx 99\%$) through data leakage.
   - All dataset partitions (Train, Validation, Test) **must be grouped by recording session / participant ID** (`GroupKFold` or `LeaveOneGroupOut`).
2. **Synthetic Data Realism Constraints:**
   - Any synthetic dataset used for local prototyping must simulate true biomechanical equations with variable cadence, phase jitter, sensor noise ($\mathcal{N}(0, \sigma^2)$), and gravity components.
   - Models trained purely on synthetic data must be explicitly labeled as **Prototype Models** in all UI presentations and documentation.
