const net = require("net");
const path = require("path");
const fs = require("fs");
const { pathToFileURL } = require("url");

async function main() {
  let aedesModule;

  // Resolve aedes module path whether running from root, backend, or elsewhere
  const candidates = [
    "aedes",
    path.resolve(__dirname, "../../backend/node_modules/aedes/aedes.js"),
    path.resolve(__dirname, "../backend/node_modules/aedes/aedes.js"),
    path.resolve(process.cwd(), "backend/node_modules/aedes/aedes.js"),
    path.resolve(process.cwd(), "node_modules/aedes/aedes.js"),
  ];

  for (const candidate of candidates) {
    try {
      if (candidate === "aedes") {
        aedesModule = await import("aedes");
      } else if (fs.existsSync(candidate)) {
        const fileUrl = pathToFileURL(candidate).href;
        aedesModule = await import(fileUrl);
      }
      if (aedesModule) break;
    } catch {
      // Try next candidate
    }
  }

  if (!aedesModule) {
    console.error("\n[BROKER ERROR] Could not locate 'aedes' module.");
    console.error("Please run: npm install in backend/ directory.\n");
    process.exit(1);
  }

  const AedesClass = aedesModule.Aedes || aedesModule.default?.Aedes || aedesModule.default;
  let aedes;
  if (AedesClass && typeof AedesClass.createBroker === "function") {
    aedes = await AedesClass.createBroker();
  } else if (typeof aedesModule.createBroker === "function") {
    aedes = await aedesModule.createBroker();
  } else if (typeof AedesClass === "function") {
    aedes = new AedesClass();
  } else {
    console.error("[BROKER ERROR] Could not initialize Aedes broker instance.");
    process.exit(1);
  }

  const PORT = parseInt(process.env.MQTT_PORT || "1883", 10);
  const HOST = process.env.MQTT_HOST || "0.0.0.0";

  // Development broker accepts all incoming connections
  aedes.authenticate = (client, username, password, callback) => {
    callback(null, true);
  };

  const server = net.createServer(aedes.handle);

  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.log("\n==================================================");
      console.log(`[INFO] Port ${PORT} is already in use.`);
      console.log("If Mosquitto or another MQTT broker is already running, you are all set!");
      console.log("You do NOT need to run this script if a broker is already active.");
      console.log("==================================================\n");
    } else {
      console.error(`\n[BROKER ERROR] ${err.message}`);
    }
    process.exit(1);
  });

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
    console.log("   - Physical ESP8266 Sensor Nodes & Raspberry Pi");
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
}

main().catch((err) => {
  console.error("Broker startup failed:", err);
  process.exit(1);
});
