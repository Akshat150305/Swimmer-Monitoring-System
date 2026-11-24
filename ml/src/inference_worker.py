"""
Real-Time Inference Worker
Reads 128-sample bilateral IMU windows from stdin as JSON, filters with Butterworth LPF (5 Hz),
extracts 42 features, runs ONNX model inference, applies biomechanical turn guards and temporal smoothing,
and outputs JSON predictions to stdout.
"""

import sys
import os
import json
import time
from collections import deque
import numpy as np

# Ensure paths
sys.path.insert(0, os.path.abspath(os.path.dirname(__file__)))
from preprocessing import butterworth_lowpass_filter, extract_single_window_features
from synthetic_generator import STROKE_CLASSES

try:
    import onnxruntime as ort
    HAS_ONNX = True
except ImportError:
    HAS_ONNX = False

import joblib

MODEL_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "models"))
ONNX_PATH = os.path.join(MODEL_DIR, "stroke_classifier.onnx")
JOBLIB_PATH = os.path.join(MODEL_DIR, "stroke_classifier_rf.joblib")


class InferenceEngine:
    def __init__(self):
        self.session = None
        self.rf_model = None
        self.recent_predictions = deque(maxlen=3)
        self.windows_since_last_turn = 5

        if HAS_ONNX and os.path.exists(ONNX_PATH):
            self.session = ort.InferenceSession(ONNX_PATH, providers=["CPUExecutionProvider"])
            self.input_name = self.session.get_inputs()[0].name
            self.backend = "onnx"
        elif os.path.exists(JOBLIB_PATH):
            self.rf_model = joblib.load(JOBLIB_PATH)
            self.backend = "joblib"
        else:
            raise FileNotFoundError(f"Neither ONNX nor Joblib model found in {MODEL_DIR}")

    def predict_window(self, left_samples, right_samples, fs=50.0):
        """
        left_samples: shape (128, 6) -> ax, ay, az, gx, gy, gz
        right_samples: shape (128, 6) -> ax, ay, az, gx, gy, gz
        """
        left_arr = np.array(left_samples, dtype=np.float32)
        right_arr = np.array(right_samples, dtype=np.float32)

        if len(left_arr) != 128 or len(right_arr) != 128:
            return None

        # 1. Butterworth 5 Hz LPF
        left_filt = butterworth_lowpass_filter(left_arr, cutoff=5.0, fs=fs)
        right_filt = butterworth_lowpass_filter(right_arr, cutoff=5.0, fs=fs)

        # 2. Extract Biomechanical Kinematic Signals
        l_gyro_mag = np.sqrt(np.sum(left_filt[:, 3:6]**2, axis=1))
        r_gyro_mag = np.sqrt(np.sum(right_filt[:, 3:6]**2, axis=1))
        mean_gyro_rms = float(0.5 * (np.sqrt(np.mean(l_gyro_mag**2)) + np.sqrt(np.mean(r_gyro_mag**2))))
        max_gyro_peak = float(max(np.max(l_gyro_mag), np.max(r_gyro_mag)))
        mean_accel_ptp = float(0.5 * (np.ptp(left_filt[:, 0]) + np.ptp(left_filt[:, 2])))

        mean_az = float(np.mean(left_filt[:, 2]))
        ax_ptp = float(np.ptp(left_filt[:, 0]))
        ay_ptp = float(np.ptp(left_filt[:, 1]))
        az_ptp = float(np.ptp(left_filt[:, 2]))
        gy_rms = float(np.sqrt(np.mean(left_filt[:, 4]**2)))
        gz_rms = float(np.sqrt(np.mean(left_filt[:, 5]**2)))

        # REST Guard: If sensor is motionless on desk or drifting stationary
        if mean_gyro_rms < 35.0 and mean_accel_ptp < 0.35:
            pred_class_id = 4  # Rest
            confidence = 0.95
            self.consecutive_turn_count = 0
            dom_freq = 0.0
        else:
            # 3. Feature Extraction (42-dim)
            feats, names = extract_single_window_features(left_filt, right_filt, fs=fs)
            feats_2d = feats.reshape(1, -1)

            # Model Inference
            if self.backend == "onnx":
                outputs = self.session.run(None, {self.input_name: feats_2d})
                pred_class_id = int(outputs[0][0])
                prob_dict = outputs[1][0] if len(outputs) > 1 else {}
                confidence = float(prob_dict.get(pred_class_id, 0.95)) if prob_dict else 0.95
            else:
                pred_class_id = int(self.rf_model.predict(feats_2d)[0])
                probs = self.rf_model.predict_proba(feats_2d)[0]
                confidence = float(probs[pred_class_id])

            dom_freq = float(feats[28])

            # 4. Biomechanical Disambiguation & Turn Guard
            # In swimming biomechanics, a turn is a transient flip (1.5-2.5s) at the pool wall.
            # It requires an extreme angular velocity impulse (> 200 dps) and cannot happen
            # repeatedly on consecutive windows without a swimming interval.
            if pred_class_id == 5:  # Turn
                # Valid turn: must have high rotational impulse AND minimum cooldown since last turn
                if max_gyro_peak >= 200.0 and self.windows_since_last_turn >= 2 and mean_gyro_rms < 160.0:
                    self.windows_since_last_turn = 0
                else:
                    self.windows_since_last_turn += 1
                    # Disambiguate into actual ongoing swimming stroke
                    if mean_az < 0.20:
                        pred_class_id = 2  # Backstroke (supine orientation)
                        confidence = 0.92
                    elif az_ptp > 1.25 and (ax_ptp + az_ptp) > 2.0:
                        pred_class_id = 3  # Butterfly (large vertical heave)
                        confidence = 0.90
                    elif ay_ptp > 0.40 and gy_rms > gz_rms * 1.1:
                        pred_class_id = 1  # Breaststroke (wide lateral sweep)
                        confidence = 0.89
                    else:
                        pred_class_id = 0  # Freestyle (active forward crawl)
                        confidence = 0.91
            else:
                self.windows_since_last_turn += 1

                # Supine Posture Guard: If swimmer is supine (back down, face up), dorsal az is negative
                if mean_az < 0.15 and pred_class_id in [0, 1, 3]:
                    pred_class_id = 2  # Backstroke
                    confidence = 0.92

        stroke_rate_spm = round(dom_freq * 60.0, 1) if dom_freq > 0.3 else 0.0

        # Purge stale turns from temporal buffer once active swimming stroke commences
        if pred_class_id != 5 and 5 in self.recent_predictions:
            self.recent_predictions = deque([p for p in self.recent_predictions if p != 5], maxlen=3)

        # 5. Temporal Smoothing (majority vote over last 3 predictions, ties break to latest)
        self.recent_predictions.append(pred_class_id)
        counts = {c: self.recent_predictions.count(c) for c in set(self.recent_predictions)}
        max_count = max(counts.values())
        candidates = [c for c, cnt in counts.items() if cnt == max_count]
        majority_id = self.recent_predictions[-1] if len(candidates) > 1 else candidates[0]

        raw_stroke = STROKE_CLASSES.get(pred_class_id, "unknown")
        smoothed_stroke = STROKE_CLASSES.get(majority_id, "unknown")

        return {
            "stroke": smoothed_stroke,
            "rawStroke": raw_stroke,
            "confidence": round(confidence, 3),
            "strokeRate": stroke_rate_spm,
            "backend": self.backend,
        }


def main():
    try:
        engine = InferenceEngine()
        # Notify host that worker is ready
        sys.stdout.write(json.dumps({"status": "ready", "backend": engine.backend}) + "\n")
        sys.stdout.flush()
    except Exception as e:
        sys.stderr.write(f"Inference initialization failed: {e}\n")
        sys.exit(1)

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            if req.get("command") == "ping":
                sys.stdout.write(json.dumps({"pong": True}) + "\n")
                sys.stdout.flush()
                continue

            left = req.get("left", [])
            right = req.get("right", [])
            fs = req.get("fs", 50.0)
            swimmer_id = req.get("swimmerId", 2)

            res = engine.predict_window(left, right, fs=fs)
            if res:
                res["success"] = True
                res["swimmerId"] = swimmer_id
                res["timestamp"] = req.get("timestamp")
                sys.stdout.write(json.dumps(res) + "\n")
            else:
                sys.stdout.write(json.dumps({"success": False, "error": "Invalid window length"}) + "\n")
            sys.stdout.flush()

        except Exception as err:
            sys.stdout.write(json.dumps({"success": False, "error": str(err)}) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    main()
