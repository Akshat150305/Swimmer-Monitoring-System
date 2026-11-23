import os
import time
import paho.mqtt.client as mqtt

BROKER_HOST = "127.0.0.1"
BROKER_PORT = 1883
MQTT_USERNAME = "swimmer"

MQTT_PASSWORD = os.getenv("MQTT_PASSWORD")

if not MQTT_PASSWORD:
    raise RuntimeError("Set MQTT_PASSWORD environment variable first")

TOPIC = "swimmer/system/test"

def on_connect(client, userdata, flags, reason_code, properties):
    print(f"Connected to MQTT broker: {reason_code}")
    client.subscribe(TOPIC)

def on_message(client, userdata, message):
    print(f"Received: {message.topic} -> {message.payload.decode()}")

client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
client.username_pw_set(MQTT_USERNAME, MQTT_PASSWORD)
client.on_connect = on_connect
client.on_message = on_message

client.connect(BROKER_HOST, BROKER_PORT, 60)
client.loop_start()

time.sleep(1)

client.publish(TOPIC, "Python MQTT test successful")
time.sleep(2)

client.loop_stop()
client.disconnect()
