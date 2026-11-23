
import { io } from "socket.io-client";

const SOCKET_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3000";

export const socket = io(SOCKET_URL, {
  transports: ["websocket", "polling"],
  autoConnect: true,
});

socket.on("connect", () => {
  console.log("Connected to Swimmer Backend:", socket.id);
});

socket.on("disconnect", () => {
  console.log("Disconnected from Swimmer Backend");
});
