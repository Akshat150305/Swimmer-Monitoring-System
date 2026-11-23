/**
 * Socket.IO Management Service
 * Handles client connections, live telemetry broadcast, and periodic quality metrics emission.
 */

const { Server } = require("socket.io");
const qualityTracker = require("./qualityTracker");

class SocketService {
  constructor() {
    this.io = null;
    this.qualityTimer = null;
  }

  init(server, corsOrigin = "http://localhost:5173") {
    this.io = new Server(server, {
      cors: {
        origin: corsOrigin,
        methods: ["GET", "POST"],
      },
    });

    this.io.on("connection", (socket) => {
      // Send current quality snapshot immediately on connect
      socket.emit("swimmer:quality", qualityTracker.getQualityMetrics());

      socket.on("disconnect", () => {
        // Handled silently
      });
    });

    // Start 1 Hz quality metrics broadcast
    this.qualityTimer = setInterval(() => {
      if (this.io && this.io.engine && this.io.engine.clientsCount > 0) {
        this.io.emit("swimmer:quality", qualityTracker.getQualityMetrics());
      }
    }, 1000);

    if (this.qualityTimer.unref) {
      this.qualityTimer.unref();
    }

    return this.io;
  }

  broadcastTelemetry(event) {
    if (this.io) {
      this.io.emit("swimmer:data", event);
    }
  }

  broadcast(event, payload) {
    if (this.io) {
      this.io.emit(event, payload);
    }
  }

  getClientCount() {
    return this.io && this.io.engine ? this.io.engine.clientsCount : 0;
  }

  getIO() {
    return this.io;
  }

  shutdown() {
    if (this.qualityTimer) {
      clearInterval(this.qualityTimer);
      this.qualityTimer = null;
    }
    if (this.io) {
      this.io.close();
      this.io = null;
    }
  }
}

// Singleton
const socketService = new SocketService();
module.exports = socketService;
