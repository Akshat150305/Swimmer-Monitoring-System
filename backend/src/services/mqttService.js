
const createMqttClient = require("../config/mqtt");
const SwimmerData = require("../models/SwimmerData");

const TOPICS = [
    "swimmer/1/data",
    "swimmer/2/left/imu",
    "swimmer/2/right/imu",
    "swimmer/2/processed"
];

let isConnected = false;
const lastPacketTimestamps = {
    "swimmer/1/data": null,
    "swimmer/2/left/imu": null,
    "swimmer/2/right/imu": null,
    "swimmer/2/processed": null
};

const getMqttStatus = () => ({
    connected: isConnected,
    lastPackets: { ...lastPacketTimestamps }
});

const startMqttService = (io) => {
    const client = createMqttClient();

    client.on("connect", () => {
        isConnected = true;
        console.log("Connected to Raspberry Pi MQTT broker");

        client.subscribe(TOPICS, { qos: 1 }, (error) => {
            if (error) {
                console.error("MQTT subscription failed:", error.message);
                return;
            }

            console.log("Subscribed to MQTT topics:");
            TOPICS.forEach(topic => console.log(`  - ${topic}`));
        });
    });

    client.on("message", async (topic, payload) => {
        try {
            const data = JSON.parse(payload.toString());

            let swimmerId;
            let dataType;

            if (topic === "swimmer/1/data") {
                swimmerId = 1;
                dataType = "simulated";
            } else if (topic === "swimmer/2/left/imu") {
                swimmerId = 2;
                dataType = "left_imu";
            } else if (topic === "swimmer/2/right/imu") {
                swimmerId = 2;
                dataType = "right_imu";
            } else if (topic === "swimmer/2/processed") {
                swimmerId = 2;
                dataType = "bilateral_processed";
            } else {
                return;
            }   

            const receivedAt = new Date();

            if (lastPacketTimestamps.hasOwnProperty(topic)) {
                lastPacketTimestamps[topic] = receivedAt.toISOString();
            }

            const event = {
                swimmerId,
                dataType,
                topic,
                receivedAt: receivedAt.toISOString(),
                data
            };

            // Persist telemetry in MongoDB.
            try {
                await SwimmerData.create({
                    swimmerId,
                    dataType,
                    topic,
                    receivedAt,
                    deviceTimestamp: data.timestamp ?? data.timestamp_ms,
                    data
                });

            } catch (dbError) {
                console.error(
                    `MongoDB telemetry save failed for ${topic}:`,
                    dbError.message
                );
            }

            // Continue live broadcasting even if database storage fails.
            io.emit("swimmer:data", event);

            console.log(
                `Received ${dataType} data for Swimmer ${swimmerId}`
            );

        } catch (error) {
            console.error(
                `MQTT message processing failed on ${topic}:`,
                error.message
            );
        }
    });

    client.on("error", (error) => {
        isConnected = false;
        console.error("MQTT error:", error.message);
    });

    client.on("reconnect", () => {
        console.log("Reconnecting to MQTT broker...");
    });

    client.on("close", () => {
        isConnected = false;
        console.log("MQTT connection closed");
    });

    return client;
};

module.exports = {
    startMqttService,
    getMqttStatus
};
