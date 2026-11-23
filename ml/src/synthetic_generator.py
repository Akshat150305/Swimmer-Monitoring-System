"""
Biomechanical Synthetic Swimming IMU Data Generator
Models dual wrist MPU6050 6-DOF kinematics (3-axis accel in g, 3-axis gyro in dps)
at 50 Hz published rate across competitive strokes, rest, and turns.
"""

import math
import uuid
import numpy as np
import pandas as pd

STROKE_CLASSES = {
    0: "freestyle",
    1: "breaststroke",
    2: "backstroke",
    3: "butterfly",
    4: "rest",
    5: "turn",
}

STROKE_NAMES_TO_ID = {v: k for k, v in STROKE_CLASSES.items()}


def generate_stroke_segment(
    stroke_name: str,
    duration_sec: float,
    cadence_spm: float = 35.0,
    fs: float = 50.0,
    noise_level: float = 0.06,
    rng: np.random.Generator = None,
):
    """
    Generates bilateral 6-DOF time series for a single continuous stroke interval.
    Returns left_df and right_df with channels: ax_g, ay_g, az_g, gx_dps, gy_dps, gz_dps.
    """
    if rng is None:
        rng = np.random.default_rng()

    n_samples = int(duration_sec * fs)
    t = np.arange(n_samples) / fs  # time in seconds
    freq = cadence_spm / 60.0  # stroke cycle frequency in Hz

    # Base gravity orientation (face down for free/breast/fly, supine for back)
    # Dorsal-palmar is Z, longitudinal is X, lateral is Y
    if stroke_name == "backstroke":
        base_az = -0.92
    elif stroke_name == "rest":
        base_az = 0.75
    else:
        base_az = 0.88

    left_ax = np.zeros(n_samples)
    left_ay = np.zeros(n_samples)
    left_az = np.full(n_samples, base_az)
    left_gx = np.zeros(n_samples)
    left_gy = np.zeros(n_samples)
    left_gz = np.zeros(n_samples)

    right_ax = np.zeros(n_samples)
    right_ay = np.zeros(n_samples)
    right_az = np.full(n_samples, base_az)
    right_gx = np.zeros(n_samples)
    right_gy = np.zeros(n_samples)
    right_gz = np.zeros(n_samples)

    if stroke_name == "freestyle":
        # Alternating arms: 180 deg (pi rad) phase difference
        # Roll oscillation of the body (~0.5 * freq)
        body_roll = 0.35 * np.sin(2 * np.pi * (freq * 0.5) * t)

        phi_l = 2 * np.pi * freq * t
        phi_r = 2 * np.pi * freq * t + np.pi

        # Acceleration: Forward surge, lateral sweep, vertical entry/exit
        left_ax = 0.75 * np.sin(phi_l) + 0.35 * np.sin(2 * phi_l)
        left_ay = 0.45 * np.cos(phi_l) + body_roll
        left_az = base_az + 0.55 * np.sin(phi_l - 0.4)

        right_ax = 0.75 * np.sin(phi_r) + 0.35 * np.sin(2 * phi_r)
        right_ay = 0.45 * np.cos(phi_r) - body_roll
        right_az = base_az + 0.55 * np.sin(phi_r - 0.4)

        # Gyro: Recovery roll and wrist yaw
        left_gx = 180.0 * np.cos(phi_l)
        left_gy = 140.0 * np.sin(phi_l)
        left_gz = 220.0 * np.sin(phi_l - 0.2)

        right_gx = 180.0 * np.cos(phi_r)
        right_gy = 140.0 * np.sin(phi_r)
        right_gz = 220.0 * np.sin(phi_r - 0.2)

    elif stroke_name == "breaststroke":
        # Synchronous arms (in-phase, 0 deg phase difference)
        # Pronounced glide: 2nd harmonic mimics pull-breathe-kick-glide
        phi = 2 * np.pi * freq * t
        pull_wave = 0.85 * np.sin(phi) + 0.65 * np.sin(2 * phi)
        glide_mask = np.clip(np.sin(phi), 0, 1)

        left_ax = pull_wave * (0.6 + 0.4 * glide_mask)
        left_ay = 0.85 * np.sin(phi + 0.3)  # Wide outward sweep
        left_az = base_az + 0.45 * np.cos(phi)

        # Right arm mirrors lateral movement (opposite Y)
        right_ax = left_ax.copy()
        right_ay = -left_ay.copy()
        right_az = left_az.copy()

        left_gx = 90.0 * np.sin(phi)
        left_gy = 210.0 * np.cos(phi)
        left_gz = 160.0 * np.sin(phi)

        right_gx = -left_gx.copy()
        right_gy = left_gy.copy()
        right_gz = -left_gz.copy()

    elif stroke_name == "backstroke":
        # Alternating arms (pi phase), supine body roll
        body_roll = 0.40 * np.sin(2 * np.pi * (freq * 0.5) * t)
        phi_l = 2 * np.pi * freq * t
        phi_r = 2 * np.pi * freq * t + np.pi

        left_ax = 0.65 * np.sin(phi_l)
        left_ay = 0.35 * np.cos(phi_l) + body_roll
        left_az = base_az - 0.50 * np.sin(phi_l)

        right_ax = 0.65 * np.sin(phi_r)
        right_ay = 0.35 * np.cos(phi_r) - body_roll
        right_az = base_az - 0.50 * np.sin(phi_r)

        left_gx = 160.0 * np.sin(phi_l)
        left_gy = 120.0 * np.cos(phi_l)
        left_gz = 200.0 * np.cos(phi_l + 0.3)

        right_gx = 160.0 * np.sin(phi_r)
        right_gy = 120.0 * np.cos(phi_r)
        right_gz = 200.0 * np.cos(phi_r + 0.3)

    elif stroke_name == "butterfly":
        # Synchronous arms with powerful vertical dolphin heave
        phi = 2 * np.pi * freq * t
        heave = 0.95 * np.sin(2 * phi)  # Two dolphin kicks per arm stroke

        left_ax = 1.10 * np.sin(phi) + 0.45 * np.sin(2 * phi)
        left_ay = 0.55 * np.cos(phi)
        left_az = base_az + heave

        right_ax = left_ax.copy()
        right_ay = -left_ay.copy()
        right_az = left_az.copy()

        left_gx = 140.0 * np.sin(phi)
        left_gy = 260.0 * np.cos(phi)
        left_gz = 190.0 * np.sin(phi)

        right_gx = -left_gx.copy()
        right_gy = left_gy.copy()
        right_gz = -left_gz.copy()

    elif stroke_name == "turn":
        # Flip/Open turn: High angular velocity transient, tuck, pushoff
        # Repeat turn motion every ~10s or fill duration
        turn_t = t % 8.0
        turn_pulse = np.exp(-((turn_t - 2.5) ** 2) / (2 * 0.6 ** 2))

        left_ax = 1.4 * turn_pulse + 0.1 * np.sin(t)
        left_ay = 0.5 * turn_pulse
        left_az = base_az + 0.8 * turn_pulse
        left_gx = 320.0 * turn_pulse
        left_gy = 280.0 * turn_pulse
        left_gz = 180.0 * turn_pulse

        right_ax = left_ax.copy()
        right_ay = -left_ay.copy()
        right_az = left_az.copy()
        right_gx = -left_gx.copy()
        right_gy = left_gy.copy()
        right_gz = -left_gz.copy()

    elif stroke_name == "rest":
        # Gentle floating / low frequency water drift
        left_ax = 0.08 * np.sin(0.4 * t)
        left_ay = 0.06 * np.cos(0.5 * t)
        left_az = base_az + 0.05 * np.sin(0.3 * t)
        left_gx = 12.0 * np.sin(0.4 * t)
        left_gy = 15.0 * np.cos(0.5 * t)
        left_gz = 8.0 * np.sin(0.3 * t)

        right_ax = 0.08 * np.sin(0.4 * t + 0.5)
        right_ay = 0.06 * np.cos(0.5 * t + 0.5)
        right_az = base_az + 0.05 * np.sin(0.3 * t + 0.5)
        right_gx = 12.0 * np.sin(0.4 * t + 0.5)
        right_gy = 15.0 * np.cos(0.5 * t + 0.5)
        right_gz = 8.0 * np.sin(0.3 * t + 0.5)

    # Add Gaussian sensor noise and splash turbulence
    left_ax += rng.normal(0, noise_level, n_samples)
    left_ay += rng.normal(0, noise_level, n_samples)
    left_az += rng.normal(0, noise_level, n_samples)
    left_gx += rng.normal(0, noise_level * 50.0, n_samples)
    left_gy += rng.normal(0, noise_level * 50.0, n_samples)
    left_gz += rng.normal(0, noise_level * 50.0, n_samples)

    right_ax += rng.normal(0, noise_level, n_samples)
    right_ay += rng.normal(0, noise_level, n_samples)
    right_az += rng.normal(0, noise_level, n_samples)
    right_gx += rng.normal(0, noise_level * 50.0, n_samples)
    right_gy += rng.normal(0, noise_level * 50.0, n_samples)
    right_gz += rng.normal(0, noise_level * 50.0, n_samples)

    left_mag = np.sqrt(left_ax ** 2 + left_ay ** 2 + left_az ** 2)
    right_mag = np.sqrt(right_ax ** 2 + right_ay ** 2 + right_az ** 2)

    left_data = {
        "ax_g": left_ax,
        "ay_g": left_ay,
        "az_g": left_az,
        "gx_dps": left_gx,
        "gy_dps": left_gy,
        "gz_dps": left_gz,
        "accel_magnitude_g": left_mag,
    }

    right_data = {
        "ax_g": right_ax,
        "ay_g": right_ay,
        "az_g": right_az,
        "gx_dps": right_gx,
        "gy_dps": right_gy,
        "gz_dps": right_gz,
        "accel_magnitude_g": right_mag,
    }

    return left_data, right_data, t


def generate_full_session(
    session_id: str = None,
    swimmer_id: int = 2,
    athlete_id: str = "swimmer_A",
    fs: float = 50.0,
    rng: np.random.Generator = None,
):
    """
    Generates a full structured workout session containing all stroke types,
    rest intervals, and turn transitions.
    """
    if rng is None:
        rng = np.random.default_rng()
    if session_id is None:
        session_id = str(uuid.uuid4())

    # Session routine: Warmup rest, freestyle laps, turn, breaststroke, turn,
    # backstroke, turn, butterfly sprint, turn, cooldown rest.
    routine = [
        ("rest", 8.0, 0.0),
        ("freestyle", 25.0, 38.0 + rng.uniform(-3, 3)),
        ("turn", 6.0, 0.0),
        ("breaststroke", 22.0, 26.0 + rng.uniform(-2, 2)),
        ("turn", 6.0, 0.0),
        ("backstroke", 24.0, 34.0 + rng.uniform(-3, 3)),
        ("turn", 6.0, 0.0),
        ("butterfly", 20.0, 32.0 + rng.uniform(-2, 2)),
        ("turn", 6.0, 0.0),
        ("rest", 10.0, 0.0),
    ]

    all_left = []
    all_right = []
    start_timestamp_ms = int(rng.uniform(10000, 50000))
    current_time_ms = start_timestamp_ms
    current_seq = int(rng.uniform(100, 1000))

    for stroke_name, duration_sec, cadence in routine:
        l_dict, r_dict, t_arr = generate_stroke_segment(
            stroke_name=stroke_name,
            duration_sec=duration_sec,
            cadence_spm=cadence,
            fs=fs,
            rng=rng,
        )

        n_pts = len(t_arr)
        timestamps = current_time_ms + (np.arange(n_pts) * (1000.0 / fs)).astype(int)
        seqs = current_seq + np.arange(n_pts)

        l_df = pd.DataFrame(l_dict)
        l_df["swimmer_id"] = swimmer_id
        l_df["node_id"] = "esp8266_left"
        l_df["side"] = "left"
        l_df["seq"] = seqs
        l_df["timestamp_ms"] = timestamps
        l_df["label"] = stroke_name
        l_df["label_id"] = STROKE_NAMES_TO_ID[stroke_name]
        l_df["session_id"] = session_id
        l_df["athlete_id"] = athlete_id

        r_df = pd.DataFrame(r_dict)
        r_df["swimmer_id"] = swimmer_id
        r_df["node_id"] = "esp8266_right"
        r_df["side"] = "right"
        r_df["seq"] = seqs
        r_df["timestamp_ms"] = timestamps
        r_df["label"] = stroke_name
        r_df["label_id"] = STROKE_NAMES_TO_ID[stroke_name]
        r_df["session_id"] = session_id
        r_df["athlete_id"] = athlete_id

        all_left.append(l_df)
        all_right.append(r_df)

        current_time_ms = timestamps[-1] + int(1000.0 / fs)
        current_seq = seqs[-1] + 1

    session_left = pd.concat(all_left, ignore_index=True)
    session_right = pd.concat(all_right, ignore_index=True)
    return session_left, session_right


def generate_benchmark_dataset(num_sessions: int = 8, num_athletes: int = 4, fs: float = 50.0):
    """
    Generates a multi-athlete, multi-session dataset suitable for participant-stratified training.
    """
    rng = np.random.default_rng(42)
    athletes = [f"athlete_{chr(65 + i)}" for i in range(num_athletes)]

    left_sessions = []
    right_sessions = []

    for i in range(num_sessions):
        athlete = athletes[i % num_athletes]
        sess_id = f"sess_{i+1:02d}_{athlete}"
        l_df, r_df = generate_full_session(
            session_id=sess_id,
            athlete_id=athlete,
            fs=fs,
            rng=rng,
        )
        left_sessions.append(l_df)
        right_sessions.append(r_df)

    dataset_left = pd.concat(left_sessions, ignore_index=True)
    dataset_right = pd.concat(right_sessions, ignore_index=True)
    return dataset_left, dataset_right


if __name__ == "__main__":
    print("[GENERATOR] Generating benchmark synthetic dataset...")
    df_l, df_r = generate_benchmark_dataset(num_sessions=6, num_athletes=3)
    print(f"[GENERATOR] Left IMU samples: {len(df_l)}, Right IMU samples: {len(df_r)}")
    print(f"[GENERATOR] Class distribution:\n{df_l['label'].value_counts()}")
