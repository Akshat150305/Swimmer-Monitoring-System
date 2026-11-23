const net = require("net");
const path = require("path");

let Aedes;
try {
  Aedes = require("aedes");
} catch {
  try {
    Aedes = require(path.join(__dirname, "../../backend/node_modules/aedes"));
  } catch (err) {
    console.error("Failed to load 'aedes'. Run 'npm install --save-dev aedes' in backend/ directory.");
    process.exit(1);
  }
}

const aedes = new Aedes();
const server = net.createServer(aedes.handle);

const PORT = parseInt(process.env.MQTT_PORT || "1883", 10);
const HOST = process.env.MQTT_HOST || "0.0.0.0";

// Dev broker accepts credentials from .env or any client
aedes.authenticate = (client, username, password, callback) => {
  callback(null, true);
};

server.listen(PORT, HOST, () => {
  console.log("==================================================");
  console.log(" SWIMMER MONITORING SYSTEM — LOCAL DEV MQTT BROKER");
  console.log("==================================================");
  console.log(` Status   : Active & Listening`);
  console.log(` Address  : mqtt://127.0.0.1:${PORT}`);
  console.log(` Network  : mqtt://${HOST}:${PORT}`);
  console.log(" Ready for:");
  console.log("   - Backend Ingestion Service");
  console.log("   - Dev Replay Tool (tools/replay/replay.js)");
  console.log("   - ESP8266 Sensor Nodes & Edge Raspberry Pi");
  console.log("--------------------------------------------------");
  console.log(" Press Ctrl+C to stop the broker.\n");
});

aedes.on("client", (client) => {
  console.log(`[BROKER] + Client connected: ${client ? client.id : "unknown"}`);
});

aedes.on("clientDisconnect", (client) => {
  console.log(`[BROKER] - Client disconnected: ${client ? client.id : "unknown"}`);
});

aedes.on("subscribe", (subscriptions, client) => {
  const topics = subscriptions.map((s) => s.topic).join(", ");
  console.log(`[BROKER] Client '${client ? client.id : "unknown"}' subscribed to: ${topics}`);
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`\n[BROKER ERROR] Port ${PORT} is already in use by another process.`);
    console.error(`If Mosquitto or another MQTT broker is already running, you do not need to run this script!`);
  } else {
    console.error(`\n[BROKER ERROR] ${err.message}`);
  }
  process.exit(1);
});
