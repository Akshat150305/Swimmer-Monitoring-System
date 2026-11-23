"""
Dataset Loader and Anti-Leakage Splitter
Enforces Rule 11: Guarantees zero data leakage by splitting on discrete recording sessions
or athletes, rather than random shuffling of overlapping sliding windows.
"""

import os
import numpy as np
import pandas as pd
from typing import Dict, List, Tuple
from synthetic_generator import generate_benchmark_dataset
from preprocessing import segment_session_into_windows


def prepare_dataset_from_sessions(
    df_left: pd.DataFrame,
    df_right: pd.DataFrame,
    window_size: int = 128,
    stride: int = 64,
    fs: float = 50.0,
):
    """
    Processes all sessions in the bilateral datasets into windowed features and targets.
    """
    unique_sessions = df_left["session_id"].unique()
    all_X = []
    all_y = []
    all_meta = []
    feature_names = None

    for sess_id in unique_sessions:
        l_sess = df_left[df_left["session_id"] == sess_id].reset_index(drop=True)
        r_sess = df_right[df_right["session_id"] == sess_id].reset_index(drop=True)

        if len(l_sess) < window_size:
            continue

        X_s, y_s, meta_s, names = segment_session_into_windows(
            l_sess, r_sess, window_size=window_size, stride=stride, fs=fs
        )

        all_X.append(X_s)
        all_y.append(y_s)
        all_meta.extend(meta_s)
        if feature_names is None:
            feature_names = names

    X = np.vstack(all_X)
    y = np.concatenate(all_y)
    return X, y, all_meta, feature_names


def group_train_test_split(
    X: np.ndarray,
    y: np.ndarray,
    meta_list: List[Dict],
    test_session_ratio: float = 0.33,
    rng_seed: int = 42,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, List[str], List[str]]:
    """
    Splits dataset by distinct session IDs to prevent cross-window data leakage.
    Ensures that test windows NEVER share a recording with training windows.
    """
    rng = np.random.default_rng(rng_seed)
    session_ids = np.array([m["session_id"] for m in meta_list])
    unique_sessions = np.unique(session_ids)

    n_test = max(1, int(len(unique_sessions) * test_session_ratio))
    shuffled_sessions = rng.permutation(unique_sessions)
    test_sessions = set(shuffled_sessions[:n_test])
    train_sessions = set(shuffled_sessions[n_test:])

    # Hard anti-leakage verification
    leakage = train_sessions.intersection(test_sessions)
    assert len(leakage) == 0, f"Critical Data Leakage Error: Overlapping sessions {leakage}"

    train_mask = np.isin(session_ids, list(train_sessions))
    test_mask = np.isin(session_ids, list(test_sessions))

    X_train, y_train = X[train_mask], y[train_mask]
    X_test, y_test = X[test_mask], y[test_mask]

    return X_train, y_train, X_test, y_test, list(train_sessions), list(test_sessions)


def generate_and_save_dataset(
    output_dir: str = "ml/data",
    num_sessions: int = 12,
    num_athletes: int = 4,
):
    """
    Generates synthetic benchmark sessions, extracts window features, splits with zero leakage,
    and saves .npz artifacts to disk.
    """
    os.makedirs(output_dir, exist_ok=True)

    print(f"[DATASET] Generating {num_sessions} sessions across {num_athletes} athletes...")
    df_l, df_r = generate_benchmark_dataset(num_sessions=num_sessions, num_athletes=num_athletes)

    print("[DATASET] Extracting 42-channel features with Butterworth 5 Hz filter...")
    X, y, meta, feat_names = prepare_dataset_from_sessions(df_l, df_r)

    print(f"[DATASET] Total segmented windows: {X.shape[0]} with {X.shape[1]} features")

    X_tr, y_tr, X_te, y_te, train_sess, test_sess = group_train_test_split(X, y, meta)

    print(f"[DATASET] Train set: {X_tr.shape[0]} windows across {len(train_sess)} sessions: {train_sess}")
    print(f"[DATASET] Test set:  {X_te.shape[0]} windows across {len(test_sess)} sessions: {test_sess}")

    np.savez_compressed(
        os.path.join(output_dir, "swimmer_dataset.npz"),
        X_train=X_tr,
        y_train=y_tr,
        X_test=X_te,
        y_test=y_te,
        feature_names=np.array(feat_names),
        train_sessions=np.array(train_sess),
        test_sessions=np.array(test_sess),
    )

    print(f"[DATASET] Saved compressed dataset to {output_dir}/swimmer_dataset.npz")
    return X_tr, y_tr, X_te, y_te, feat_names


if __name__ == "__main__":
    generate_and_save_dataset()
