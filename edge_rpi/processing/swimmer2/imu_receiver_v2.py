import os
import csv
import json
import math
import time
import uuid
import logging
from pathlib import Path
from datetime import datetime, timezone
from logging.handlers import RotatingFileHandler
from synchronizer import create_synchronizer
import paho.mqtt.client as mqtt


# ============================================================
# 1. CONFIGURATION
# ============================================================

PROJECT_ROOT = Path.home() / "Swimmer_Monitoring_System"
LOG_DIR = PROJECT_ROOT / "raspberry_pi" / "logs"
LOG_DIR.mkdir(parents=True, exist_ok=True)

CSV_FILE = LOG_DIR / "swimmer2_imu_v2.csv"
LOG_FILE = LOG_DIR / "swimmer2_receiver_v2.log"

MQTT_HOST = "127.0.0.1"
MQTT_PORT = 1883
MQTT_USERNAME = "swimmer"
MQTT_PASSWORD = os.getenv("MQTT_PASSWORD")

MQTT_TOPICS = [
    ("swimmer/2/left/imu", 1),
    ("swimmer/2/right/imu", 1),
]

KEEPALIVE = 60
SUMMARY_INTERVAL = 100

# A backwards uptime jump larger than this, combined with
# a backwards sequence number, is treated as a likely reboot.
REBOOT_ROLLBACK_THRESHOLD_MS = 1000


synchronizer = None
mqtt_client = None

PROCESSED_TOPIC = "swimmer/2/processed"

# ============================================================
# 2. LOGGING
# ============================================================

logger = logging.getLogger("Swimmer2ReceiverV2")
logger.setLevel(logging.INFO)
logger.propagate = False

if not logger.handlers:
    formatter = logging.Formatter(
        "%(asctime)s | %(levelname)s | %(message)s"
    )

    file_handler = RotatingFileHandler(
        LOG_FILE,
        maxBytes=5 * 1024 * 1024,
        backupCount=5
    )
    file_handler.setFormatter(formatter)

    console_handler = logging.StreamHandler()
    console_handler.setFormatter(formatter)

    logger.addHandler(file_handler)
    logger.addHandler(console_handler)


# ============================================================
# 3. CSV STORAGE
# ============================================================

CSV_FIELDS = [
    "received_at_utc",
    "receive_monotonic_ns",

    "topic",
    "swimmer_id",
    "node_id",
    "side",

    "session_id",

    "seq",
    "timestamp_ms",

    "sequence_diff",
    "device_time_diff_ms",

    "sequence_anomaly",
    "out_of_order",
    "duplicate",
    "session_reset",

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
]

csv_file = None
csv_writer = None


def initialize_csv():
    global csv_file, csv_writer

    new_file = (
        not CSV_FILE.exists()
        or CSV_FILE.stat().st_size == 0
    )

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
# 4. PER-NODE STATE
# ============================================================

def new_node_state():
    return {
        "received": 0,
        "invalid": 0,
        "sequence_anomalies": 0,
        "out_of_order": 0,
        "duplicates": 0,
        "session_resets": 0,

        "last_seq": None,
        "last_timestamp": None,

        "session_id": str(uuid.uuid4()),
    }


node_stats = {
    "left": new_node_state(),
    "right": new_node_state(),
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

    if (
        isinstance(data["seq"], bool)
        or not isinstance(data["seq"], int)
        or data["seq"] < 0
    ):
        return False, "Invalid sequence number"

    if (
        isinstance(data["timestamp_ms"], bool)
        or not isinstance(data["timestamp_ms"], int)
        or data["timestamp_ms"] < 0
    ):
        return False, "Invalid device timestamp"

    numeric_fields = [
        "ax_g", "ay_g", "az_g",
        "gx_raw_dps", "gy_raw_dps", "gz_raw_dps",
        "gx_dps", "gy_dps", "gz_dps",
        "accel_magnitude_g",
    ]

    for field in numeric_fields:
        value = data[field]

        if (
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
        ):
            return False, f"Invalid numeric value: {field}"

    return True, None


# ============================================================
# 6. SESSION AND SEQUENCE TRACKING
# ============================================================

def inspect_packet_timing(side, seq, timestamp_ms):

    stats = node_stats[side]

    previous_seq = stats["last_seq"]
    previous_timestamp = stats["last_timestamp"]

    sequence_diff = None
    device_time_diff = None

    sequence_anomaly = False
    out_of_order = False
    duplicate = False
    session_reset = False

    # First packet observed for this node.
    if previous_seq is None:
        stats["last_seq"] = seq
        stats["last_timestamp"] = timestamp_ms

        return {
            "sequence_diff": None,
            "device_time_diff_ms": None,
            "sequence_anomaly": False,
            "out_of_order": False,
            "duplicate": False,
            "session_reset": False,
        }

    sequence_diff = seq - previous_seq
    device_time_diff = timestamp_ms - previous_timestamp

    # Likely ESP32 reboot:
    # Both device uptime and sequence number move backwards,
    # with a substantial uptime rollback.
    if (
        device_time_diff < -REBOOT_ROLLBACK_THRESHOLD_MS
        and sequence_diff < 0
    ):
        session_reset = True

        stats["session_id"] = str(uuid.uuid4())
        stats["session_resets"] += 1

        logger.warning(
            "%s: probable ESP32 reboot; starting new session "
            "(old_seq=%d, new_seq=%d, uptime_change=%d ms)",
            side.upper(),
            previous_seq,
            seq,
            device_time_diff
        )

        stats["last_seq"] = seq
        stats["last_timestamp"] = timestamp_ms

    elif sequence_diff == 0:
        duplicate = True
        sequence_anomaly = True

        stats["duplicates"] += 1
        stats["sequence_anomalies"] += 1

    elif sequence_diff < 0 or device_time_diff < 0:
        out_of_order = True
        sequence_anomaly = True

        stats["out_of_order"] += 1
        stats["sequence_anomalies"] += 1

        logger.warning(
            "%s: out-of-order packet "
            "(seq_diff=%d, device_time_diff=%d ms)",
            side.upper(),
            sequence_diff,
            device_time_diff
        )

    else:
        # Positive increments are recorded, not interpreted
        # using a fixed expected sequence step.
        if sequence_diff != 1:
            sequence_anomaly = True
            stats["sequence_anomalies"] += 1

        # Advance tracking only for packets that move forward
        # in both sequence and device time.
        stats["last_seq"] = seq
        stats["last_timestamp"] = timestamp_ms

    return {
        "sequence_diff": sequence_diff,
        "device_time_diff_ms": device_time_diff,
        "sequence_anomaly": sequence_anomaly,
        "out_of_order": out_of_order,
        "duplicate": duplicate,
        "session_reset": session_reset,
    }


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

def publish_processed_data(payload):
    global mqtt_client

    if mqtt_client is None or not mqtt_client.is_connected():
        logger.warning("MQTT unavailable: processed pair not published")
        return

    result = mqtt_client.publish(
        PROCESSED_TOPIC,
        json.dumps(payload),
        qos=1
    )

    if result.rc != mqtt.MQTT_ERR_SUCCESS:
        logger.error("Failed to queue processed MQTT message")

def on_connect(client, userdata, flags, reason_code, properties):

    if reason_code == 0:
        logger.info("Connected to Raspberry Pi MQTT broker")

        result, _ = client.subscribe(MQTT_TOPICS)

        if result == mqtt.MQTT_ERR_SUCCESS:
            logger.info("Subscribed to both Swimmer 2 IMU topics")
        else:
            logger.error("MQTT subscription request failed")

    else:
        logger.error("MQTT connection failed: %s", reason_code)


def on_disconnect(
    client,
    userdata,
    disconnect_flags,
    reason_code,
    properties
):
    if reason_code != 0:
        logger.warning(
            "Unexpected MQTT disconnect: %s",
            reason_code
        )


def on_message(client, userdata, message):

    topic = message.topic

    if topic == "swimmer/2/left/imu":
        side = "left"

    elif topic == "swimmer/2/right/imu":
        side = "right"

    else:
        logger.warning("Unexpected topic: %s", topic)
        return

    try:
        data = json.loads(message.payload.decode("utf-8"))

    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        node_stats[side]["invalid"] += 1
        logger.error("Invalid JSON from %s: %s", topic, error)
        return

    valid, error = validate_packet(data, side)

    if not valid:
        node_stats[side]["invalid"] += 1
        logger.error("Invalid packet from %s: %s", topic, error)
        return

    stats = node_stats[side]

    # Record Pi arrival clocks as close to callback entry as possible.
    received_at = datetime.now(timezone.utc).isoformat()
    receive_monotonic_ns = time.monotonic_ns()

    timing = inspect_packet_timing(
        side,
        data["seq"],
        data["timestamp_ms"]
    )

    accel_magnitude, gyro_magnitude = calculate_metrics(data)

    stats["received"] += 1

    row = {
        "received_at_utc": received_at,
        "receive_monotonic_ns": receive_monotonic_ns,

        "topic": topic,
        "swimmer_id": data["swimmer_id"],
        "node_id": data["node_id"],
        "side": data["side"],

        "session_id": stats["session_id"],

        "seq": data["seq"],
        "timestamp_ms": data["timestamp_ms"],

        "sequence_diff": timing["sequence_diff"],
        "device_time_diff_ms": timing["device_time_diff_ms"],

        "sequence_anomaly": timing["sequence_anomaly"],
        "out_of_order": timing["out_of_order"],
        "duplicate": timing["duplicate"],
        "session_reset": timing["session_reset"],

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
    }

    # Every valid MQTT packet is preserved, including flagged packets.
    csv_writer.writerow(row)
    if stats["received"] % 50 == 0:
        csv_file.flush()

    # Send the validated packet to the bilateral synchronizer.
    synchronizer.add_packet({
        "side": side,
        "session_id": stats["session_id"],
        "seq": data["seq"],
        "timestamp_ms": data["timestamp_ms"],
        "receive_monotonic_ns": receive_monotonic_ns,

        "ax_g": data["ax_g"],
        "ay_g": data["ay_g"],
        "az_g": data["az_g"],

        "gx_dps": data["gx_dps"],
        "gy_dps": data["gy_dps"],
        "gz_dps": data["gz_dps"],

        "accel_magnitude_g": accel_magnitude,
        "gyro_magnitude_dps": gyro_magnitude,
    })

    if stats["received"] % SUMMARY_INTERVAL == 0:
        logger.info(
            "%s | Received=%d | Invalid=%d | "
            "Sequence anomalies=%d | Out-of-order=%d | "
            "Duplicates=%d | Sessions=%d | "
            "Accel=%.3fg | Gyro=%.3f deg/s",
            side.upper(),
            stats["received"],
            stats["invalid"],
            stats["sequence_anomalies"],
            stats["out_of_order"],
            stats["duplicates"],
            stats["session_resets"],
            accel_magnitude,
            gyro_magnitude
        )


# ============================================================
# 9. MAIN PROGRAM
# ============================================================

def main():

    global synchronizer, mqtt_client
    if not MQTT_PASSWORD:
        raise RuntimeError(
            "MQTT_PASSWORD is not set. "
            "Export it before starting the receiver."
        )

    initialize_csv()
    synchronizer = create_synchronizer(tolerance_ms=10)

    logger.info("========================================")
    logger.info("SWIMMER MONITORING SYSTEM")
    logger.info("SWIMMER 2 DUAL-IMU RECEIVER V2")
    logger.info("========================================")

    logger.info("MQTT broker: %s:%d", MQTT_HOST, MQTT_PORT)
    logger.info("CSV output: %s", CSV_FILE)
    logger.info("Log output: %s", LOG_FILE)

    logger.info(
        "Initial LEFT session: %s",
        node_stats["left"]["session_id"]
    )
    logger.info(
        "Initial RIGHT session: %s",
        node_stats["right"]["session_id"]
    )

    client = mqtt.Client(
        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
        client_id="swimmer2-dual-imu-receiver-v2",
        protocol=mqtt.MQTTv311
    )
    mqtt_client = client

    client.username_pw_set(
        MQTT_USERNAME,
        MQTT_PASSWORD
    )

    client.on_connect = on_connect
    client.on_disconnect = on_disconnect
    client.on_message = on_message

    synchronizer.set_publish_callback(publish_processed_data)

    client.reconnect_delay_set(
        min_delay=1,
        max_delay=30
    )

    try:
        logger.info("Starting MQTT receiver V2...")

        client.connect(
            MQTT_HOST,
            MQTT_PORT,
            KEEPALIVE
        )

        client.loop_forever(retry_first_connection=True)

    except KeyboardInterrupt:
        logger.info("Receiver V2 stopped by user")

    except Exception:
        logger.exception("Receiver V2 encountered an error")
        raise

    finally:
        client.disconnect()
        
        if synchronizer:
            synchronizer.close()

        if csv_file:
            csv_file.close()

        logger.info("Receiver V2 shutdown complete")


if __name__ == "__main__":
    main()
