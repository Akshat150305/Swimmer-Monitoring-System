
import json
import math
import os
import random
import signal
import time

import paho.mqtt.client as mqtt


# --------------------------------------------------
# MQTT CONFIGURATION
# --------------------------------------------------

MQTT_HOST = os.getenv("MQTT_HOST", "127.0.0.1")
MQTT_PORT = int(os.getenv("MQTT_PORT", "1883"))
MQTT_USERNAME = os.getenv("MQTT_USERNAME", "swimmer")
MQTT_PASSWORD = os.getenv("MQTT_PASSWORD")

DATA_TOPIC = "swimmer/1/data"
CONTROL_TOPIC = "swimmer/1/control"

PUBLISH_INTERVAL = 1.0
POOL_LENGTH = 50.0


# --------------------------------------------------
# SIMULATION STATE
# --------------------------------------------------

running = True
swimming = True

stroke_type = "freestyle"

start_time = time.monotonic()
previous_time = start_time

distance = 0.0
fatigue = 0.05

phase = 0.0
sequence = 0

current_hr = 78.0


# --------------------------------------------------
# MQTT CALLBACKS
# --------------------------------------------------

def on_connect(client, userdata, flags, rc):
    if rc == 0:
        print("Connected to Raspberry Pi MQTT broker")
        client.subscribe(CONTROL_TOPIC, qos=1)
        print(f"Subscribed to {CONTROL_TOPIC}")
    else:
        print("MQTT connection failed:", rc)



def on_message(client, userdata, message):
    global swimming, distance, fatigue
    global stroke_type, start_time, current_hr

    try:
        command = message.payload.decode().strip().upper()

        print("Received command:", command)

        if command == "START":
            swimming = True
            print("Swimmer 1 started")

        elif command == "STOP":
            swimming = False
            print("Swimmer 1 stopped")

        elif command == "RESET":
            distance = 0.0
            fatigue = 0.05
            current_hr = 78.0
            start_time = time.monotonic()
            print("Swimmer 1 reset")

        elif command in [
            "FREESTYLE",
            "BUTTERFLY",
            "BREASTSTROKE",
            "BACKSTROKE"
        ]:
            stroke_type = command.lower()
            print("Stroke changed to:", stroke_type)

    except Exception as error:
        print("Control command error:", error)

# --------------------------------------------------
# PHYSIOLOGICAL SIMULATION
# --------------------------------------------------

def simulate(dt):
    global fatigue, distance, current_hr, phase

    if swimming:
        fatigue += 0.0015 * dt
    else:
        fatigue -= 0.003 * dt

    fatigue = max(0.0, min(1.0, fatigue))

    velocity = max(0.4, 1.6 - (fatigue * 0.9)) if swimming else 0.0

    if swimming:
        distance += velocity * dt

    effort = fatigue * 30.0

    target_hr = 78.0 + effort + random.uniform(-2.0, 2.0)
    current_hr += (target_hr - current_hr) * min(dt * 0.5, 1.0)

    hr = round(current_hr, 1)

    spo2 = round(
        max(90.0, min(100.0, 98.0 - fatigue * 2.0
                       + random.uniform(-0.4, 0.4))),
        1
    )

    breath_rate = round(
        max(10.0, min(40.0, 15.0 + fatigue * 10.0
                       + random.uniform(-0.8, 0.8))),
        1
    )

    velocity = round(velocity + random.uniform(-0.015, 0.015), 3)

    return hr, spo2, breath_rate, velocity


# --------------------------------------------------
# SYNTHETIC IMU SIMULATION
# --------------------------------------------------

def simulate_imu(dt):
    global phase

    frequency = 2.0 if swimming else 0.15
    phase += 2.0 * math.pi * frequency * dt

    if swimming:
        ax = math.sin(phase) * 0.6 + random.gauss(0, 0.04)
        ay = math.cos(phase) * 0.3 + random.gauss(0, 0.04)
        az = 1.0 + math.sin(phase * 0.5) * 0.15 + random.gauss(0, 0.03)

        gx = math.cos(phase) * 35.0 + random.gauss(0, 2.0)
        gy = math.sin(phase) * 25.0 + random.gauss(0, 2.0)
        gz = math.sin(phase * 0.5) * 15.0 + random.gauss(0, 1.5)

    else:
        ax = random.gauss(0, 0.02)
        ay = random.gauss(0, 0.02)
        az = 1.0 + random.gauss(0, 0.02)

        gx = random.gauss(0, 0.5)
        gy = random.gauss(0, 0.5)
        gz = random.gauss(0, 0.5)

    return {
        "ax": round(ax, 4),
        "ay": round(ay, 4),
        "az": round(az, 4),
        "gx": round(gx, 3),
        "gy": round(gy, 3),
        "gz": round(gz, 3)
    }


# --------------------------------------------------
# MAIN DATA GENERATOR
# --------------------------------------------------

def generate_payload(dt):
    global sequence

    hr, spo2, br, velocity = simulate(dt)
    imu = simulate_imu(dt)

    completed_lengths = int(distance // POOL_LENGTH)

    alert = "normal"

    if hr > 170 or spo2 < 93:
        alert = "warning"

    payload = {
        "id": 1,
        "status": "swimming" if swimming else "stopped",
        "stroke_type": stroke_type,
        "hr": hr,
        "spo2": spo2,
        "br": br,
        "fatigue": round(fatigue, 4),
        "velocity": velocity,
        "distance": round(distance, 3),
        "lap": completed_lengths,
        "length": completed_lengths,
        "timestamp": int((time.monotonic() - start_time) * 1000),
        "alert": alert,
        "imu": imu
    }

    sequence += 1

    return payload


# --------------------------------------------------
# SHUTDOWN
# --------------------------------------------------

def shutdown(signum, frame):
    global running
    running = False
    print("\nStopping Swimmer 1 simulator...")


# --------------------------------------------------
# MAIN
# --------------------------------------------------

def main():

    global running, previous_time

    if not MQTT_PASSWORD:
        raise RuntimeError(
            "MQTT_PASSWORD environment variable is missing."
        )

    if hasattr(mqtt, "CallbackAPIVersion"):
        client = mqtt.Client(
            callback_api_version=mqtt.CallbackAPIVersion.VERSION1,
            client_id="swimmer1-pi-simulator"
        )
    else:
        client = mqtt.Client(client_id="swimmer1-pi-simulator")

    client.username_pw_set(MQTT_USERNAME, MQTT_PASSWORD)

    client.on_connect = on_connect
    client.on_message = on_message

    print("Connecting to MQTT broker:", MQTT_HOST)

    client.connect(MQTT_HOST, MQTT_PORT, 60)
    client.loop_start()

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    print("Swimmer 1 simulator started")
    print("Publishing to:", DATA_TOPIC)

    try:
        while running:

            current_time = time.monotonic()
            dt = min(current_time - previous_time, 2.0)
            previous_time = current_time

            payload = generate_payload(dt)

            client.publish(
                DATA_TOPIC,
                json.dumps(payload),
                qos=1
            )

            print(
                f"HR={payload['hr']} | "
                f"SpO2={payload['spo2']} | "
                f"Fatigue={payload['fatigue']} | "
                f"Velocity={payload['velocity']} | "
                f"Distance={payload['distance']}m"
            )

            time.sleep(PUBLISH_INTERVAL)

    finally:
        client.loop_stop()
        client.disconnect()
        print("Swimmer 1 simulator disconnected")


if __name__ == "__main__":
    main()
