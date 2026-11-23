
require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const startMqttService = require("./services/mqttService");
const connectDatabase = require("./config/database");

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
    res.json({
        success: true,
        server: "running",
        database: "connected"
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
