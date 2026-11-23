require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const mongoose = require("mongoose");

const connectDatabase = require("./config/database");
const socketService = require("./services/socketService");
const { startMqttService, getMqttStatus } = require("./services/mqttService");
const swimmerRoutes = require("./routes/swimmerRoutes");
const sessionRoutes = require("./routes/sessionRoutes");
const gamificationRoutes = require("./routes/gamificationRoutes");
const sessionService = require("./services/sessionService");
const inferenceService = require("./services/inferenceService");

const DB_STATES = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

const app = express();
const server = http.createServer(app);

const corsOrigin = process.env.CORS_ORIGIN || "http://localhost:5173";

// Initialize Socket.IO with socketService
const io = socketService.init(server, corsOrigin);

app.use(
  cors({
    origin: corsOrigin,
  })
);

app.use(express.json());

// Base Route
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Swimmer Monitoring System Backend is running",
    version: "2.0.0",
  });
});

// Comprehensive Health Check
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
      name: mongoose.connection.name || null,
    },
    mqtt: {
      connected: mqttStatus.connected,
      lastPackets: mqttStatus.lastPackets,
      packetCounts: mqttStatus.packetCounts,
    },
    ingestion: {
      validation: mqttStatus.validation,
      batcher: mqttStatus.batcher,
    },
    socketClients: socketService.getClientCount(),
  });
});

// REST API Routes
app.use("/api/swimmers", swimmerRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/gamification", gamificationRoutes);

const PORT = process.env.PORT || 3000;

const startServer = async () => {
  try {
    await connectDatabase();
    await sessionService.init();

    server.listen(PORT, "0.0.0.0", () => {
      console.log(`Backend running on port ${PORT}`);
      startMqttService(io);
      inferenceService.start();
    });
  } catch (error) {
    console.error("Server startup failed:", error);
    process.exit(1);
  }
};

// Start server only if executed directly
if (require.main === module) {
  startServer();
}

module.exports = { app, server };
