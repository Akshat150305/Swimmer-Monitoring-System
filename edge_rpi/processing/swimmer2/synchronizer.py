
import csv
import logging
from collections import deque
from pathlib import Path

TOLERANCE_MS = 10
TOLERANCE_NS = TOLERANCE_MS * 1_000_000

LOG_DIR = Path(__file__).resolve().parents[2] / "logs"

SYNC_FILE = LOG_DIR / "swimmer2_synchronized.csv"
PROCESSED_FILE = LOG_DIR / "swimmer2_processed.csv"
UNMATCHED_FILE = LOG_DIR / "swimmer2_unmatched.csv"

RAW_FIELDS = [
    "received_at_utc",
    "receive_monotonic_ns",
    "side",
    "session_id",
    "seq",
    "timestamp_ms",
    "ax_g", "ay_g", "az_g",
    "gx_dps", "gy_dps", "gz_dps",
    "accel_magnitude_g",
    "gyro_magnitude_dps",
]

SYNC_FIELDS = [
    "pair_id",
    "sync_tolerance_ms",
    "left_session_id",
    "right_session_id",
    "left_seq",
    "right_seq",
    "left_timestamp_ms",
    "right_timestamp_ms",
    "left_receive_monotonic_ns",
    "right_receive_monotonic_ns",
    "arrival_delta_ms",
    "left_ax_g", "left_ay_g", "left_az_g",
    "right_ax_g", "right_ay_g", "right_az_g",
    "left_gx_dps", "left_gy_dps", "left_gz_dps",
    "right_gx_dps", "right_gy_dps", "right_gz_dps",
]

PROCESSED_FIELDS = [
    "pair_id",
    "arrival_delta_ms",
    "left_accel_magnitude_g",
    "right_accel_magnitude_g",
    "mean_accel_magnitude_g",
    "accel_magnitude_difference_g",
    "left_gyro_magnitude_dps",
    "right_gyro_magnitude_dps",
    "mean_gyro_magnitude_dps",
    "gyro_magnitude_difference_dps",
    "accel_symmetry_ratio",
    "gyro_symmetry_ratio",
]

UNMATCHED_FIELDS = [
    "side",
    "session_id",
    "seq",
    "timestamp_ms",
    "receive_monotonic_ns",
    "reason",
]


def number(packet, field):
    return float(packet[field])


def safe_ratio(a, b):
    denominator = max(abs(a), abs(b))
    if denominator == 0:
        return 1.0
    return min(abs(a), abs(b)) / denominator


class Swimmer2Synchronizer:

    def __init__(self, tolerance_ms=TOLERANCE_MS):
        self.tolerance_ns = int(tolerance_ms * 1_000_000)
        self.tolerance_ms = tolerance_ms

        self.buffers = {
            "left": deque(),
            "right": deque(),
        }

        self.sessions = {
            "left": None,
            "right": None,
        }

        self.latest_time = {
            "left": None,
            "right": None,
        }

        self.pair_counter = 0
        self.stats = {
            "pairs": 0,
            "unmatched": 0,
        }
        self.publish_callback = None

        LOG_DIR.mkdir(parents=True, exist_ok=True)

        self.sync_file = open(SYNC_FILE, "a", newline="")
        self.processed_file = open(PROCESSED_FILE, "a", newline="")
        self.unmatched_file = open(UNMATCHED_FILE, "a", newline="")

        self.sync_writer = csv.DictWriter(
            self.sync_file, fieldnames=SYNC_FIELDS
        )
        self.processed_writer = csv.DictWriter(
            self.processed_file, fieldnames=PROCESSED_FIELDS
        )
        self.unmatched_writer = csv.DictWriter(
            self.unmatched_file, fieldnames=UNMATCHED_FIELDS
        )

        for file, writer in [
            (self.sync_file, self.sync_writer),
            (self.processed_file, self.processed_writer),
            (self.unmatched_file, self.unmatched_writer),
        ]:
            if file.tell() == 0:
                writer.writeheader()

        logging.info(
            "Swimmer 2 synchronizer initialized: tolerance=%s ms",
            tolerance_ms,
        )
    def set_publish_callback(self, callback):
        self.publish_callback = callback

    def log_unmatched(self, packet, reason):
        self.unmatched_writer.writerow({
            "side": packet["side"],
            "session_id": packet["session_id"],
            "seq": packet["seq"],
            "timestamp_ms": packet["timestamp_ms"],
            "receive_monotonic_ns": packet["receive_monotonic_ns"],
            "reason": reason,
        })

        self.unmatched_file.flush()
        self.stats["unmatched"] += 1

    def flush_buffers(self, reason):
        for side in ("left", "right"):
            while self.buffers[side]:
                packet = self.buffers[side].popleft()
                self.log_unmatched(packet, reason)

    def make_pair(self, left, right):
        self.pair_counter += 1
        pair_id = self.pair_counter

        left_time = int(left["receive_monotonic_ns"])
        right_time = int(right["receive_monotonic_ns"])

        arrival_delta_ms = abs(right_time - left_time) / 1_000_000

        left_accel = number(left, "accel_magnitude_g")
        right_accel = number(right, "accel_magnitude_g")

        left_gyro = number(left, "gyro_magnitude_dps")
        right_gyro = number(right, "gyro_magnitude_dps")

        self.sync_writer.writerow({
            "pair_id": pair_id,
            "sync_tolerance_ms": self.tolerance_ms,
            "left_session_id": left["session_id"],
            "right_session_id": right["session_id"],
            "left_seq": left["seq"],
            "right_seq": right["seq"],
            "left_timestamp_ms": left["timestamp_ms"],
            "right_timestamp_ms": right["timestamp_ms"],
            "left_receive_monotonic_ns": left_time,
            "right_receive_monotonic_ns": right_time,
            "arrival_delta_ms": arrival_delta_ms,
            "left_ax_g": left["ax_g"],
            "left_ay_g": left["ay_g"],
            "left_az_g": left["az_g"],
            "right_ax_g": right["ax_g"],
            "right_ay_g": right["ay_g"],
            "right_az_g": right["az_g"],
            "left_gx_dps": left["gx_dps"],
            "left_gy_dps": left["gy_dps"],
            "left_gz_dps": left["gz_dps"],
            "right_gx_dps": right["gx_dps"],
            "right_gy_dps": right["gy_dps"],
            "right_gz_dps": right["gz_dps"],
        })

        processed_data = {
            "pair_id": pair_id,
            "arrival_delta_ms": arrival_delta_ms,
            "left_accel_magnitude_g": left_accel,
            "right_accel_magnitude_g": right_accel,
            "mean_accel_magnitude_g": (left_accel + right_accel) / 2,
            "accel_magnitude_difference_g": abs(left_accel - right_accel),
            "left_gyro_magnitude_dps": left_gyro,
            "right_gyro_magnitude_dps": right_gyro,
            "mean_gyro_magnitude_dps": (left_gyro + right_gyro) / 2,
            "gyro_magnitude_difference_dps": abs(left_gyro - right_gyro),
            "accel_symmetry_ratio": safe_ratio(left_accel, right_accel),
            "gyro_symmetry_ratio": safe_ratio(left_gyro, right_gyro),
        }

        # Preserve processed data in CSV.
        self.processed_writer.writerow(processed_data)

        self.sync_file.flush()
        self.processed_file.flush()

        # Publish the same processed pair to MQTT.
        if self.publish_callback is not None:
            mqtt_payload = {
                "swimmer_id": 2,
                "data_type": "bilateral_processed",
                "left_source": "real",
                "right_source": "real",
                "left_session_id": left["session_id"],
                "right_session_id": right["session_id"],
                "left_seq": left["seq"],
                "right_seq": right["seq"],
                "left_timestamp_ms": left["timestamp_ms"],
                "right_timestamp_ms": right["timestamp_ms"],
                **processed_data,
            }

            try:
                self.publish_callback(mqtt_payload)
            except Exception:
                logging.exception("Processed MQTT publishing failed")

        

        self.sync_file.flush()
        self.processed_file.flush()

        self.stats["pairs"] += 1

    def match_available(self):
        left_buffer = self.buffers["left"]
        right_buffer = self.buffers["right"]

        while left_buffer and right_buffer:
            best = None

            for i, left in enumerate(left_buffer):
                left_time = int(left["receive_monotonic_ns"])

                for j, right in enumerate(right_buffer):
                    right_time = int(right["receive_monotonic_ns"])
                    delta = abs(left_time - right_time)

                    if delta <= self.tolerance_ns:
                        if best is None or delta < best[0]:
                            best = (delta, i, j)

            if best is None:
                break

            _, left_index, right_index = best

            left = left_buffer[left_index]
            right = right_buffer[right_index]

            del left_buffer[left_index]
            del right_buffer[right_index]

            self.make_pair(left, right)

    def expire_old_packets(self):
        for side in ("left", "right"):
            opposite = "right" if side == "left" else "left"
            opposite_latest = self.latest_time[opposite]

            if opposite_latest is None:
                continue

            buffer = self.buffers[side]

            while buffer:
                packet_time = int(buffer[0]["receive_monotonic_ns"])

                if packet_time < opposite_latest - self.tolerance_ns:
                    packet = buffer.popleft()
                    self.log_unmatched(packet, "no_partner_within_tolerance")
                else:
                    break

    def add_packet(self, packet):
        side = packet.get("side")

        if side not in ("left", "right"):
            logging.warning("Synchronizer received unknown side: %s", side)
            return

        session_id = packet.get("session_id")

        if self.sessions[side] is None:
            self.sessions[side] = session_id

        elif self.sessions[side] != session_id:
            logging.warning(
                "%s session changed. Clearing pending synchronization buffers.",
                side,
            )

            self.flush_buffers("session_change")
            self.sessions[side] = session_id

        packet_time = int(packet["receive_monotonic_ns"])

        self.latest_time[side] = packet_time
        self.buffers[side].append(dict(packet))

        self.match_available()
        self.expire_old_packets()

    def close(self):
        self.flush_buffers("receiver_shutdown")

        self.sync_file.close()
        self.processed_file.close()
        self.unmatched_file.close()

        logging.info(
            "Synchronizer stopped. Pairs=%s, unmatched=%s",
            self.stats["pairs"],
            self.stats["unmatched"],
        )


def create_synchronizer(tolerance_ms=TOLERANCE_MS):
    return Swimmer2Synchronizer(tolerance_ms)
