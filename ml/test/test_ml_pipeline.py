"""
Unit Tests for Python ML Data Pipeline & Synthetic Generator
Verifies generation fidelity, filtering, feature shapes, and anti-leakage splitting.
"""

import sys
import os
import unittest
import numpy as np

# Add ml/src to path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "src")))

from synthetic_generator import generate_stroke_segment, generate_benchmark_dataset, STROKE_CLASSES
from preprocessing import butterworth_lowpass_filter, extract_single_window_features
from dataset import prepare_dataset_from_sessions, group_train_test_split


class TestMLPipeline(unittest.TestCase):
    def test_synthetic_stroke_generation(self):
        """Verifies each stroke generates valid 6-DOF channels without NaNs."""
        for stroke_id, stroke_name in STROKE_CLASSES.items():
            l_data, r_data, t = generate_stroke_segment(
                stroke_name=stroke_name, duration_sec=5.0, cadence_spm=35.0, fs=50.0
            )

            self.assertEqual(len(t), 250)
            self.assertEqual(len(l_data["ax_g"]), 250)
            self.assertFalse(np.isnan(l_data["ax_g"]).any())
            self.assertFalse(np.isnan(r_data["gz_dps"]).any())

    def test_bilateral_kinematic_phase_relationships(self):
        """Verifies alternating vs synchronous arm cross-correlations."""
        # Freestyle (alternating) should have negative zero-lag cross-correlation
        l_free, r_free, _ = generate_stroke_segment("freestyle", duration_sec=10.0, noise_level=0.01)
        corr_free = np.corrcoef(l_free["ax_g"], r_free["ax_g"])[0, 1]
        self.assertLess(corr_free, -0.3, "Freestyle arms should be out of phase (negative correlation)")

        # Breaststroke (synchronous) should have positive cross-correlation
        l_breast, r_breast, _ = generate_stroke_segment("breaststroke", duration_sec=10.0, noise_level=0.01)
        corr_breast = np.corrcoef(l_breast["ax_g"], r_breast["ax_g"])[0, 1]
        self.assertGreater(corr_breast, 0.5, "Breaststroke arms should be in phase (positive correlation)")

    def test_butterworth_filter(self):
        """Verifies low-pass filter preserves low-frequency kinematics and attenuates high frequencies."""
        fs = 50.0
        t = np.arange(250) / fs
        # 1 Hz stroke signal + 20 Hz splash noise
        signal_clean = np.sin(2 * np.pi * 1.0 * t)
        noise = 0.8 * np.sin(2 * np.pi * 20.0 * t)
        signal_noisy = signal_clean + noise

        filtered = butterworth_lowpass_filter(signal_noisy, cutoff=5.0, fs=fs)

        # High-frequency noise should be dramatically attenuated
        noise_residual = np.std(filtered - signal_clean)
        self.assertLess(noise_residual, 0.25)

    def test_feature_extraction_dimension_and_validity(self):
        """Verifies exactly 42 finite numeric features are extracted per window."""
        win_size = 128
        left_win = np.random.randn(win_size, 6).astype(np.float32)
        right_win = np.random.randn(win_size, 6).astype(np.float32)

        feats, names = extract_single_window_features(left_win, right_win, fs=50.0)

        self.assertEqual(len(feats), 42)
        self.assertEqual(len(names), 42)
        self.assertTrue(np.all(np.isfinite(feats)))

    def test_anti_leakage_group_split(self):
        """Verifies Rule 11: Train and test sets share ZERO recording sessions."""
        df_l, df_r = generate_benchmark_dataset(num_sessions=6, num_athletes=3)
        X, y, meta, _ = prepare_dataset_from_sessions(df_l, df_r, window_size=128, stride=64)

        X_tr, y_tr, X_te, y_te, train_sess, test_sess = group_train_test_split(
            X, y, meta, test_session_ratio=0.33
        )

        # Verify non-empty
        self.assertGreater(len(X_tr), 0)
        self.assertGreater(len(X_te), 0)

        # Verify strict zero session overlap
        overlap = set(train_sess).intersection(set(test_sess))
        self.assertEqual(len(overlap), 0, "Data leakage detected between train and test sessions!")


if __name__ == "__main__":
    unittest.main()
