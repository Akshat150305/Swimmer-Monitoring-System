
const mqtt = require("mqtt");

const createMqttClient = () => {
    const host = process.env.MQTT_HOST;
    const port = Number(process.env.MQTT_PORT || 1883);

    if (!host || !process.env.MQTT_USERNAME || !process.env.MQTT_PASSWORD) {
        throw new Error("MQTT configuration is incomplete. Check your .env file.");
    }

    const client = mqtt.connect(`mqtt://${host}:${port}`, {
        username: process.env.MQTT_USERNAME,
        password: process.env.MQTT_PASSWORD,
        clientId: `swimmer-backend-${Date.now()}`,
        clean: true,
        connectTimeout: 10000,
        reconnectPeriod: 3000
    });

    return client;
};

module.exports = createMqttClient;
