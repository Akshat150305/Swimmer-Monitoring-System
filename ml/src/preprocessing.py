"""
Swimming IMU Preprocessing & Feature Extraction Pipeline
Implements digital Butterworth low-pass filtering (5 Hz), sliding window segmentation (128 samples),
and statistical/spectral/bilateral feature extraction.
"""

import numpy as np
from scipy import signal
from scipy.stats import skew, kurtosis


def butterworth_lowpass_filter(data: np.ndarray, cutoff: float = 5.0, fs: float = 50.0, order: int = 4) -> np.ndarray:
    """
    Applies zero-phase forward-backward Butterworth low-pass filter (filtfilt).
    Removes high-frequency water impact splash noise while preserving 0.5-2.5 Hz stroke kinematics.
    """
    nyquist = 0.5 * fs
    normal_cutoff = cutoff / nyquist
    b, a = signal.butter(order, normal_cutoff, btype="low", analog=False)

    if data.ndim == 1:
        return signal.filtfilt(b, a, data)
    else:
        # Filter each channel along time axis (axis 0)
        return signal.filtfilt(b, a, data, axis=0)


def compute_spectral_features(sig: np.ndarray, fs: float = 50.0):
    """
    Computes dominant frequency (Hz), spectral energy, and spectral entropy in stroke band (0.3 - 3.0 Hz).
    """
    n = len(sig)
    # Detrend and window
    sig_detrend = sig - np.mean(sig)
    fft_vals = np.fft.rfft(sig_detrend * np.hanning(n))
    fft_freqs = np.fft.rfftfreq(n, d=1.0 / fs)
    power_spectrum = np.abs(fft_vals) ** 2

    # Mask to stroke band (0.3 to 3.0 Hz)
    stroke_mask = (fft_freqs >= 0.3) & (fft_freqs <= 3.0)
    if np.any(stroke_mask):
        band_power = power_spectrum[stroke_mask]
        band_freqs = fft_freqs[stroke_mask]
        total_band_energy = float(np.sum(band_power))
        dominant_freq = float(band_freqs[np.argmax(band_power)])

        # Spectral entropy
        prob = band_power / (total_band_energy + 1e-12)
        spectral_entropy = -float(np.sum(prob * np.log2(prob + 1e-12)))
    else:
        dominant_freq = 0.0
        total_band_energy = 0.0
        spectral_entropy = 0.0

    return dominant_freq, total_band_energy, spectral_entropy


def extract_single_window_features(left_win: np.ndarray, right_win: np.ndarray, fs: float = 50.0):
    """
    Extracts 42 statistical, kinematic, and bilateral features from a single window.
    left_win: shape (W, 6) -> [ax_g, ay_g, az_g, gx_dps, gy_dps, gz_dps]
    right_win: shape (W, 6) -> [ax_g, ay_g, az_g, gx_dps, gy_dps, gz_dps]
    """
    features = []
    feature_names = []

    axes = ["ax", "ay", "az", "gx", "gy", "gz"]

    # 1. Left Arm Kinematic Features (6 axes x 4 = 24 features)
    for i, axis in enumerate(axes):
        col = left_win[:, i]
        mean_val = float(np.mean(col))
        std_val = float(np.std(col))
        rms_val = float(np.sqrt(np.mean(col ** 2)))
        ptp_val = float(np.ptp(col))

        features.extend([mean_val, std_val, rms_val, ptp_val])
        feature_names.extend([
            f"L_{axis}_mean",
            f"L_{axis}_std",
            f"L_{axis}_rms",
            f"L_{axis}_ptp",
        ])

    # 2. Right Arm Summary Accel/Gyro RMS & Peak (4 features)
    r_accel_rms = float(np.sqrt(np.mean(right_win[:, :3] ** 2)))
    r_gyro_rms = float(np.sqrt(np.mean(right_win[:, 3:6] ** 2)))
    r_ax_ptp = float(np.ptp(right_win[:, 0]))
    r_gz_ptp = float(np.ptp(right_win[:, 5]))
    features.extend([r_accel_rms, r_gyro_rms, r_ax_ptp, r_gz_ptp])
    feature_names.extend(["R_accel_rms", "R_gyro_rms", "R_ax_ptp", "R_gz_ptp"])

    # 3. Spectral Features on Left Longitude (ax) and Roll (gz) (6 features)
    dom_freq_ax, energy_ax, entropy_ax = compute_spectral_features(left_win[:, 0], fs)
    dom_freq_gz, energy_gz, entropy_gz = compute_spectral_features(left_win[:, 5], fs)
    features.extend([dom_freq_ax, energy_ax, entropy_ax, dom_freq_gz, energy_gz, entropy_gz])
    feature_names.extend([
        "L_ax_dom_freq",
        "L_ax_spectral_energy",
        "L_ax_spectral_entropy",
        "L_gz_dom_freq",
        "L_gz_spectral_energy",
        "L_gz_spectral_entropy",
    ])

    # 4. Bilateral Coordination & Cross-Correlation (4 features)
    # Peak cross-correlation between left and right ax
    l_ax = left_win[:, 0] - np.mean(left_win[:, 0])
    r_ax = right_win[:, 0] - np.mean(right_win[:, 0])
    norm_l = np.linalg.norm(l_ax)
    norm_r = np.linalg.norm(r_ax)

    if norm_l > 1e-6 and norm_r > 1e-6:
        xcorr = np.correlate(l_ax / norm_l, r_ax / norm_r, mode="full")
        peak_xcorr = float(np.max(xcorr))
        lag_zero_corr = float(np.corrcoef(left_win[:, 0], right_win[:, 0])[0, 1])
    else:
        peak_xcorr = 0.0
        lag_zero_corr = 0.0

    # Symmetry ratio of acceleration magnitudes
    l_mag = np.mean(np.sqrt(np.sum(left_win[:, :3] ** 2, axis=1)))
    r_mag = np.mean(np.sqrt(np.sum(right_win[:, :3] ** 2, axis=1)))
    symm_ratio = float(l_mag / (l_mag + r_mag + 1e-6))
    mag_diff = float(abs(l_mag - r_mag))

    features.extend([peak_xcorr, lag_zero_corr, symm_ratio, mag_diff])
    feature_names.extend([
        "bilateral_peak_xcorr",
        "bilateral_zero_lag_corr",
        "bilateral_accel_symmetry",
        "bilateral_accel_mag_diff",
    ])

    # 5. Non-linear shape: Skewness and Kurtosis of Left ax and az (4 features)
    features.extend([
        float(skew(left_win[:, 0])),
        float(kurtosis(left_win[:, 0])),
        float(skew(left_win[:, 2])),
        float(kurtosis(left_win[:, 2])),
    ])
    feature_names.extend([
        "L_ax_skew",
        "L_ax_kurt",
        "L_az_skew",
        "L_az_kurt",
    ])

    return np.array(features, dtype=np.float32), feature_names


def segment_session_into_windows(
    df_left,
    df_right,
    window_size: int = 128,
    stride: int = 64,
    fs: float = 50.0,
    filter_data: bool = True,
):
    """
    Segments a paired bilateral session DataFrame into feature vectors X and target labels y.
    """
    cols = ["ax_g", "ay_g", "az_g", "gx_dps", "gy_dps", "gz_dps"]

    left_raw = df_left[cols].values
    right_raw = df_right[cols].values

    if filter_data:
        left_mat = butterworth_lowpass_filter(left_raw, cutoff=5.0, fs=fs)
        right_mat = butterworth_lowpass_filter(right_raw, cutoff=5.0, fs=fs)
    else:
        left_mat = left_raw
        right_mat = right_raw

    n_samples = len(df_left)
    X_list = []
    y_list = []
    meta_list = []
    names = None

    for start_idx in range(0, n_samples - window_size + 1, stride):
        end_idx = start_idx + window_size

        l_win = left_mat[start_idx:end_idx]
        r_win = right_mat[start_idx:end_idx]

        feats, names = extract_single_window_features(l_win, r_win, fs=fs)

        # Label: majority label in the window
        win_labels = df_left["label_id"].iloc[start_idx:end_idx]
        majority_label = int(win_labels.mode()[0])

        sess_id = df_left["session_id"].iloc[start_idx]
        athlete_id = df_left["athlete_id"].iloc[start_idx]

        X_list.append(feats)
        y_list.append(majority_label)
        meta_list.append({
            "session_id": sess_id,
            "athlete_id": athlete_id,
            "start_ms": int(df_left["timestamp_ms"].iloc[start_idx]),
            "end_ms": int(df_left["timestamp_ms"].iloc[end_idx - 1]),
        })

    X = np.array(X_list, dtype=np.float32)
    y = np.array(y_list, dtype=np.int64)
    return X, y, meta_list, names
