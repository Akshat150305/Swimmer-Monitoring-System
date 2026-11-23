"""
Real-Time Inference Worker
Reads 128-sample bilateral IMU windows from stdin as JSON, filters with Butterworth LPF (5 Hz),
extracts 42 features, runs ONNX model inference, applies temporal smoothing, and outputs
JSON predictions to stdout.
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

        # 2. Feature Extraction (42-dim)
        feats, names = extract_single_window_features(left_filt, right_filt, fs=fs)
        feats_2d = feats.reshape(1, -1)

        # 3. Model Inference
        if self.backend == "onnx":
            outputs = self.session.run(None, {self.input_name: feats_2d})
            pred_class_id = int(outputs[0][0])
            # Probability dictionary from ONNX
            prob_dict = outputs[1][0] if len(outputs) > 1 else {}
            confidence = float(prob_dict.get(pred_class_id, 0.95)) if prob_dict else 0.95
        else:
            pred_class_id = int(self.rf_model.predict(feats_2d)[0])
            probs = self.rf_model.predict_proba(feats_2d)[0]
            confidence = float(probs[pred_class_id])

        # Stroke frequency estimate from features (L_ax_dom_freq is index 28)
        dom_freq = float(feats[28])
        stroke_rate_spm = round(dom_freq * 60.0, 1) if dom_freq > 0.3 else 0.0

        # 4. Temporal Smoothing (majority vote over last 3 predictions)
        self.recent_predictions.append(pred_class_id)
        majority_id = max(set(self.recent_predictions), key=self.recent_predictions.count)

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

            left = req.get("left")
            right = req.get("right")
            swimmer_id = req.get("swimmerId", 2)
            fs = float(req.get("fs", 50.0))

            pred = engine.predict_window(left, right, fs=fs)
            if pred:
                pred["swimmerId"] = swimmer_id
                pred["timestamp"] = req.get("timestamp", time.time())
                pred["success"] = True
                sys.stdout.write(json.dumps(pred) + "\n")
            else:
                sys.stdout.write(json.dumps({"success": False, "error": "Insufficient window size"}) + "\n")
            sys.stdout.flush()

        except Exception as e:
            sys.stdout.write(json.dumps({"success": False, "error": str(e)}) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    main()
