import { createRelayServer } from "./server.js";

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "0.0.0.0";
const PERSIST_PATH = process.env.RELAY_DATA_PATH || "data/relay-store.json";

const { server } = createRelayServer({ persistPath: PERSIST_PATH });

server.listen(PORT, HOST, () => {
  console.log(`[Voxtrona Relay] Running!`);
  console.log(`  Local URL : http://localhost:${PORT}`);
  console.log(`  Health    : http://localhost:${PORT}/health`);
  console.log(`  WebSocket : ws://localhost:${PORT}/ws`);
});

process.on("SIGINT", () => {
  server.close(() => process.exit(0));
});
process.on("SIGTERM", () => {
  server.close(() => process.exit(0));
});
