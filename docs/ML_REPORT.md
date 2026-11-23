# Swimming Stroke Machine Learning & Inference Verification Report

## 1. Overview & Evaluation Protocol
This report documents the machine learning performance, generalization verification, and ONNX runtime benchmarks for bilateral IMU swimming stroke classification.

### Anti-Leakage & Participant Stratification (Rule 11)
- **Protocol:** Session-wise Group Holdout. Overlapping sliding windows from the same recording session NEVER cross the train-test boundary.
- **Training Dataset:** 918 windows across 9 distinct sessions: `sess_12_athlete_D, sess_02_athlete_B, sess_10_athlete_B, sess_05_athlete_A, sess_06_athlete_B, sess_11_athlete_C, sess_04_athlete_D, sess_03_athlete_C, sess_09_athlete_A`
- **Holdout Test Dataset:** 306 windows across 3 distinct sessions: `sess_01_athlete_A, sess_07_athlete_C, sess_08_athlete_D`
- **Verification:** Zero session overlap confirmed (`len(train_sessions ∩ test_sessions) == 0`).

> [!IMPORTANT]
> **Model Status: PROTOTYPE MODEL.** Per Project Rules 1 & 11, this model was trained on biomechanically grounded synthetic IMU sensor time series modeling 4 competitive strokes, rest, and turns at 50 Hz. In-water validation with competitive swimmers is required before claiming clinical or Olympic ground-truth accuracy.

## 2. Model Performance Benchmark Comparison
| Model Architecture | Accuracy | Balanced Acc | Macro F1 | Weighted F1 | Latency / Window |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **RandomForest** | 100.00% | 100.00% | 100.00% | 100.00% | 26.2 µs |
| **HistGradientBoosting** | 99.67% | 99.54% | 99.62% | 99.67% | 25.4 µs |
| **SVM_RBF** | 100.00% | 100.00% | 100.00% | 100.00% | 15.9 µs |

- **ONNX Runtime (C-Optimized CPU Execution):** **22.11 µs** (0.022 ms) per 128-sample window. At an inference stride of 25 samples (500 ms), real-time inference consumes < 0.1% CPU budget.

## 3. Class-by-Class Performance (Random Forest)
| Stroke Class | Precision | Recall | F1-Score | Support (Windows) |
| :--- | :--- | :--- | :--- | :--- |
| **Freestyle** | 100.0% | 100.0% | 100.0% | 57.0 |
| **Breaststroke** | 100.0% | 100.0% | 100.0% | 51.0 |
| **Backstroke** | 100.0% | 100.0% | 100.0% | 57.0 |
| **Butterfly** | 100.0% | 100.0% | 100.0% | 48.0 |
| **Rest** | 100.0% | 100.0% | 100.0% | 36.0 |
| **Turn** | 100.0% | 100.0% | 100.0% | 57.0 |

## 4. Confusion Matrix (Holdout Test Sessions)
| True \ Pred | FREE | BREA | BACK | BUTT | REST | TURN |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Freestyle** | 57 | 0 | 0 | 0 | 0 | 0 |
| **Breaststroke** | 0 | 51 | 0 | 0 | 0 | 0 |
| **Backstroke** | 0 | 0 | 57 | 0 | 0 | 0 |
| **Butterfly** | 0 | 0 | 0 | 48 | 0 | 0 |
| **Rest** | 0 | 0 | 0 | 0 | 36 | 0 |
| **Turn** | 0 | 0 | 0 | 0 | 0 | 57 |

## 5. Top Biomechanical Feature Importances (Gini Index)
| Rank | Feature Description | Axis / Modality | Importance Weight |
| :---: | :--- | :--- | :--- |
| 1 | `R_gz_ptp` | IMU Kinematic Metric | 8.15% |
| 2 | `L_az_mean` | IMU Kinematic Metric | 7.64% |
| 3 | `L_gz_std` | IMU Kinematic Metric | 6.60% |
| 4 | `bilateral_zero_lag_corr` | IMU Kinematic Metric | 6.43% |
| 5 | `L_gz_ptp` | IMU Kinematic Metric | 6.33% |
| 6 | `R_ax_ptp` | IMU Kinematic Metric | 5.93% |
| 7 | `L_ax_ptp` | IMU Kinematic Metric | 5.85% |
| 8 | `L_gy_ptp` | IMU Kinematic Metric | 5.39% |
| 9 | `L_gz_spectral_energy` | IMU Kinematic Metric | 5.14% |
| 10 | `L_ay_ptp` | IMU Kinematic Metric | 4.72% |
| 11 | `L_gz_rms` | IMU Kinematic Metric | 4.63% |
| 12 | `L_ay_std` | IMU Kinematic Metric | 4.55% |
| 13 | `L_gy_std` | IMU Kinematic Metric | 3.45% |
| 14 | `L_ax_std` | IMU Kinematic Metric | 3.36% |
| 15 | `L_ay_rms` | IMU Kinematic Metric | 2.97% |

## 6. Key Biomechanical Discriminators
1. **`bilateral_peak_xcorr`:** Strongly differentiates alternating strokes (freestyle, backstroke with negative correlation $\approx -0.8$) from synchronous strokes (breaststroke, butterfly with positive correlation $\approx +0.9$).
2. **`L_az_mean`:** Directly identifies supine swimming (backstroke has inverted gravity component $a_z \approx -0.9g$ vs prone swimming $a_z \approx +0.88g$).
3. **`L_ax_ptp` & `L_gz_ptp`:** Differentiates high-energy butterfly arm recovery from low-energy resting floating.
