
import os
import csv
import json
import math
import time
import logging
from pathlib import Path
from datetime import datetime, timezone
from logging.handlers import RotatingFileHandler

import paho.mqtt.client as mqtt


# ============================================================
# 1. PROJECT PATHS AND CONFIGURATION
# ============================================================

PROJECT_ROOT = Path.home() / "Swimmer_Monitoring_System"

LOG_DIR = PROJECT_ROOT / "raspberry_pi" / "logs"
LOG_DIR.mkdir(parents=True, exist_ok=True)

CSV_FILE = LOG_DIR / "swimmer2_imu.csv"
LOG_FILE = LOG_DIR / "swimmer2_receiver.log"

MQTT_HOST = "127.0.0.1"
MQTT_PORT = 1883
MQTT_USERNAME = "swimmer"
MQTT_PASSWORD = os.getenv("MQTT_PASSWORD")

MQTT_TOPICS = [
    ("swimmer/2/left/imu", 1),
    ("swimmer/2/right/imu", 1),
]

KEEPALIVE = 60

# Print a summary every N accepted packets per node.
SUMMARY_INTERVAL = 100


# ============================================================
# 2. LOGGING
# ============================================================

logger = logging.getLogger("Swimmer2Receiver")
logger.setLevel(logging.INFO)

file_handler = RotatingFileHandler(
    LOG_FILE,
    maxBytes=5 * 1024 * 1024,
    backupCount=5
)

console_handler = logging.StreamHandler()

formatter = logging.Formatter(
    "%(asctime)s | %(levelname)s | %(message)s"
)

file_handler.setFormatter(formatter)
console_handler.setFormatter(formatter)

logger.addHandler(file_handler)
logger.addHandler(console_handler)


# ============================================================
# 3. CSV STORAGE
# ============================================================

CSV_FIELDS = [
    "received_at_utc",
    "topic",
    "swimmer_id",
    "node_id",
    "side",
    "seq",
    "timestamp_ms",

    "ax_g",
    "ay_g",
    "az_g",

    "gx_raw_dps",
    "gy_raw_dps",
    "gz_raw_dps",

    "gx_dps",
    "gy_dps",
    "gz_dps",

    "accel_magnitude_g",
    "gyro_magnitude_dps",

    "sequence_gap",
]

csv_file = None
csv_writer = None


def initialize_csv():
    global csv_file, csv_writer

    new_file = not CSV_FILE.exists() or CSV_FILE.stat().st_size == 0

    csv_file = open(
        CSV_FILE,
        "a",
        newline="",
        buffering=1
    )

    csv_writer = csv.DictWriter(
        csv_file,
        fieldnames=CSV_FIELDS
    )

    if new_file:
        csv_writer.writeheader()
        csv_file.flush()


# ============================================================
# 4. NODE STATISTICS
# ============================================================

node_stats = {
    "left": {
        "received": 0,
        "invalid": 0,
        "missing": 0,
        "out_of_order": 0,
        "last_seq": None,
        "last_timestamp": None,
    },

    "right": {
        "received": 0,
        "invalid": 0,
        "missing": 0,
        "out_of_order": 0,
        "last_seq": None,
        "last_timestamp": None,
    },
}


# ============================================================
# 5. PACKET VALIDATION
# ============================================================

REQUIRED_FIELDS = [
    "swimmer_id",
    "node_id",
    "side",
    "seq",
    "timestamp_ms",

    "ax_g",
    "ay_g",
    "az_g",

    "gx_raw_dps",
    "gy_raw_dps",
    "gz_raw_dps",

    "gx_dps",
    "gy_dps",
    "gz_dps",

    "accel_magnitude_g",
]


def validate_packet(data, expected_side):

    if not isinstance(data, dict):
        return False, "Packet is not a JSON object"

    for field in REQUIRED_FIELDS:
        if field not in data:
            return False, f"Missing field: {field}"

    if data["swimmer_id"] != 2:
        return False, "Unexpected swimmer ID"

    if data["node_id"] != expected_side:
        return False, "Node ID does not match topic"

    if data["side"] != expected_side:
        return False, "Side does not match topic"

    if isinstance(data["seq"], bool) or not isinstance(data["seq"], int):
        return False, "Sequence number must be an integer"

    if data["seq"] < 0:
        return False, "Negative sequence number"

    if (
        isinstance(data["timestamp_ms"], bool)
        or not isinstance(data["timestamp_ms"], int)
        or data["timestamp_ms"] < 0
    ):
        return False, "Invalid timestamp"

    numeric_fields = [
        "ax_g", "ay_g", "az_g",
        "gx_raw_dps", "gy_raw_dps", "gz_raw_dps",
        "gx_dps", "gy_dps", "gz_dps",
        "accel_magnitude_g",
    ]

    for field in numeric_fields:
        value = data[field]

        if isinstance(value, bool) or not isinstance(value, (int, float)):
            return False, f"Non-numeric value: {field}"

        if not math.isfinite(value):
            return False, f"Non-finite value: {field}"

    return True, None


# ============================================================
# 6. SEQUENCE NUMBER TRACKING
# ============================================================


def update_sequence_stats(side, seq):

    stats = node_stats[side]
    gap = 0

    previous = stats["last_seq"]

    if previous is not None:

        difference = seq - previous

        # ESP32 samples at 100 Hz and publishes every
        # second sample at approximately 50 Hz.
        EXPECTED_SEQUENCE_STEP =1

        if difference <= 0:

            stats["out_of_order"] += 1

            logger.warning(
                "%s node: duplicate/out-of-order packet "
                "(previous=%d, current=%d)",
                side, previous, seq
            )

            return None

        if difference % EXPECTED_SEQUENCE_STEP != 0:

            logger.warning(
                "%s node: unexpected sequence increment "
                "(previous=%d, current=%d, difference=%d)",
                side, previous, seq, difference
            )

        else:

            gap = (difference // EXPECTED_SEQUENCE_STEP) - 1

            if gap > 0:

                stats["missing"] += gap

                logger.warning(
                    "%s node: %d published packets missing "
                    "(previous=%d, current=%d)",
                    side, gap, previous, seq
                )

    stats["last_seq"] = seq

    return gap

# ============================================================
# 7. DERIVED METRICS
# ============================================================

def calculate_metrics(data):

    ax = float(data["ax_g"])
    ay = float(data["ay_g"])
    az = float(data["az_g"])

    gx = float(data["gx_dps"])
    gy = float(data["gy_dps"])
    gz = float(data["gz_dps"])

    accel_magnitude = math.sqrt(
        ax * ax + ay * ay + az * az
    )

    gyro_magnitude = math.sqrt(
        gx * gx + gy * gy + gz * gz
    )

    return accel_magnitude, gyro_magnitude


# ============================================================
# 8. MQTT CALLBACKS
# ============================================================

def on_connect(client, userdata, flags, reason_code, properties):

    if reason_code == 0:
        logger.info("Connected to Raspberry Pi MQTT broker")

        result, mid = client.subscribe(MQTT_TOPICS)

        if result == mqtt.MQTT_ERR_SUCCESS:
            logger.info(
                "Subscribed to both Swimmer 2 IMU topics"
            )
        else:
            logger.error("MQTT subscription request failed")

    else:
        logger.error(
            "MQTT connection failed: %s",
            reason_code
        )


def on_disconnect(client, userdata, disconnect_flags, reason_code, properties):

    if reason_code != 0:
        logger.warning(
            "Unexpected MQTT disconnect: %s. "
            "Client will attempt reconnection.",
            reason_code
        )


def on_message(client, userdata, message):

    topic = message.topic

    if topic == "swimmer/2/left/imu":
        expected_side = "left"

    elif topic == "swimmer/2/right/imu":
        expected_side = "right"

    else:
        logger.warning("Unexpected topic: %s", topic)
        return

    try:
        data = json.loads(message.payload.decode("utf-8"))

    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        node_stats[expected_side]["invalid"] += 1
        logger.error("Invalid JSON from %s: %s", topic, error)
        return

    valid, error = validate_packet(data, expected_side)

    if not valid:
        node_stats[expected_side]["invalid"] += 1
        logger.error("Invalid packet from %s: %s", topic, error)
        return

    stats = node_stats[expected_side]

    gap = update_sequence_stats(
        expected_side,
        data["seq"]
    )

    if gap is None:
        return

    received_at = datetime.now(timezone.utc).isoformat()

    accel_magnitude, gyro_magnitude = calculate_metrics(data)

    stats["received"] += 1
    stats["last_timestamp"] = data["timestamp_ms"]

    row = {
        "received_at_utc": received_at,
        "topic": topic,
        "swimmer_id": data["swimmer_id"],
        "node_id": data["node_id"],
        "side": data["side"],
        "seq": data["seq"],
        "timestamp_ms": data["timestamp_ms"],

        "ax_g": data["ax_g"],
        "ay_g": data["ay_g"],
        "az_g": data["az_g"],

        "gx_raw_dps": data["gx_raw_dps"],
        "gy_raw_dps": data["gy_raw_dps"],
        "gz_raw_dps": data["gz_raw_dps"],

        "gx_dps": data["gx_dps"],
        "gy_dps": data["gy_dps"],
        "gz_dps": data["gz_dps"],

        "accel_magnitude_g": accel_magnitude,
        "gyro_magnitude_dps": gyro_magnitude,

        "sequence_gap": gap,
    }

    csv_writer.writerow(row)
    csv_file.flush()

    if stats["received"] % SUMMARY_INTERVAL == 0:

        logger.info(
            "%s | Received=%d | Missing=%d | Invalid=%d "
            "| Accel=%.3fg | Gyro=%.3f deg/s",
            expected_side.upper(),
            stats["received"],
            stats["missing"],
            stats["invalid"],
            accel_magnitude,
            gyro_magnitude
        )


# ============================================================
# 9. MAIN PROGRAM
# ============================================================

def main():

    if not MQTT_PASSWORD:
        raise RuntimeError(
            "MQTT_PASSWORD is not set. "
            "Export it before starting the receiver."
        )

    initialize_csv()

    logger.info("========================================")
    logger.info("SWIMMER MONITORING SYSTEM")
    logger.info("SWIMMER 2 DUAL-IMU RECEIVER")
    logger.info("========================================")

    logger.info("MQTT broker: %s:%d", MQTT_HOST, MQTT_PORT)
    logger.info("CSV output: %s", CSV_FILE)
    logger.info("Log output: %s", LOG_FILE)

    client = mqtt.Client(
        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
        client_id="swimmer2-dual-imu-receiver",
        protocol=mqtt.MQTTv311
    )

    client.username_pw_set(
        MQTT_USERNAME,
        MQTT_PASSWORD
    )

    client.on_connect = on_connect
    client.on_disconnect = on_disconnect
    client.on_message = on_message

    client.reconnect_delay_set(
        min_delay=1,
        max_delay=30
    )

    try:
        logger.info("Starting MQTT receiver...")

        client.connect(
            MQTT_HOST,
            MQTT_PORT,
            KEEPALIVE
        )

        client.loop_forever(retry_first_connection=True)

    except KeyboardInterrupt:
        logger.info("Receiver stopped by user")

    except Exception:
        logger.exception("Receiver encountered an error")
        raise

    finally:

        client.disconnect()

        if csv_file:
            csv_file.close()

        logger.info("Receiver shutdown complete")


if __name__ == "__main__":
    main()
