
require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const mongoose = require("mongoose");
const { Server } = require("socket.io");
const { startMqttService, getMqttStatus } = require("./services/mqttService");
const connectDatabase = require("./config/database");

const DB_STATES = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting"
};

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: process.env.CORS_ORIGIN || "http://localhost:5173",
        methods: ["GET", "POST"]
    }
});

app.use(cors({
    origin: process.env.CORS_ORIGIN || "http://localhost:5173"
}));

app.use(express.json());

app.get("/", (req, res) => {
    res.json({
        success: true,
        message: "Swimmer Monitoring System Backend is running"
    });
});

app.get("/api/health", (req, res) => {
    const dbState = DB_STATES[mongoose.connection.readyState] || "unknown";
    const mqttStatus = getMqttStatus();
    const isHealthy = mongoose.connection.readyState === 1 && mqttStatus.connected;

    res.status(isHealthy ? 200 : 503).json({
        success: isHealthy,
        server: "running",
        uptimeSeconds: Math.floor(process.uptime()),
        database: {
            state: dbState,
            readyState: mongoose.connection.readyState,
            name: mongoose.connection.name || null
        },
        mqtt: {
            connected: mqttStatus.connected,
            lastPackets: mqttStatus.lastPackets
        }
    });
});

io.on("connection", (socket) => {
    console.log("Frontend connected:", socket.id);

    socket.on("disconnect", () => {
        console.log("Frontend disconnected:", socket.id);
    });
});

const PORT = process.env.PORT || 3000;

const startServer = async () => {
    try {
        await connectDatabase();

        server.listen(PORT, "0.0.0.0", () => {
            console.log(`Backend running on port ${PORT}`);

            startMqttService(io);
        });

    } catch (error) {
        console.error("Server startup failed:", error);
        process.exit(1);
    }
};

startServer();
