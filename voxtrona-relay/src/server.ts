import http from "node:http";
import express from "express";
import cors from "cors";
import { WebSocketServer, WebSocket } from "ws";
import { RelayStore } from "./store.js";
import { resolveYtAudioStream, searchYtMusic } from "./ytProxy.js";

interface ClientMeta {
  ws: WebSocket;
  roomId: string;
  role: "desktop" | "mobile";
  deviceId?: string;
  deviceName?: string;
  isAlive: boolean;
}

export interface RelayServerOptions {
  persistPath?: string | null;
}

export function createRelayServer(options: RelayServerOptions = {}) {
  const store = new RelayStore(options.persistPath);
  const app = express();

  app.use(cors({ origin: "*" }));
  app.use(express.json({ limit: "2mb" }));

  const clientsByRoom = new Map<string, Set<ClientMeta>>();
  const lastDesktopStateByRoom = new Map<string, unknown>();

  function getRoomClients(roomId: string): Set<ClientMeta> {
    let set = clientsByRoom.get(roomId);
    if (!set) {
      set = new Set();
      clientsByRoom.set(roomId, set);
    }
    return set;
  }

  function broadcastToRoom(
    roomId: string,
    payload: unknown,
    filter?: (c: ClientMeta) => boolean
  ) {
    const set = clientsByRoom.get(roomId);
    if (!set) return;
    const raw = JSON.stringify(payload);
    for (const client of set) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;
      if (filter && !filter(client)) continue;
      client.ws.send(raw);
    }
  }

  function isDesktopOnline(roomId: string): boolean {
    const set = clientsByRoom.get(roomId);
    if (!set) return false;
    for (const c of set) {
      if (c.role === "desktop" && c.ws.readyState === WebSocket.OPEN) return true;
    }
    return false;
  }

  function onlineMobileIds(roomId: string): Set<string> {
    const out = new Set<string>();
    const set = clientsByRoom.get(roomId);
    if (!set) return out;
    for (const c of set) {
      if (c.role === "mobile" && c.deviceId && c.ws.readyState === WebSocket.OPEN) {
        out.add(c.deviceId);
      }
    }
    return out;
  }

  function extractAuth(req: express.Request) {
    const roomId = String(req.headers["x-voxtrona-room"] || req.query.room || "");
    const authHeader = String(req.headers.authorization || "");
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : String(req.headers["x-voxtrona-token"] || req.query.token || "");
    return store.authenticate(roomId, token);
  }

  // Root status page
  app.get("/", (_req, res) => {
    res.type("html").send(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Voxtrona Cloud Relay</title>
<style>body{font-family:system-ui,sans-serif;background:#090b10;color:#f4f4f5;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}
.card{background:#141822;border:1px solid rgba(255,255,255,.1);border-radius:16px;padding:24px 28px;max-width:440px}
.ok{color:#34d399;font-weight:700}code{background:#090b10;padding:2px 6px;border-radius:6px;color:#22d3ee}</style></head>
<body><div class="card">
<h2 style="margin:0 0 8px">Voxtrona Cloud Relay</h2>
<p class="ok">● Server is running</p>
<p style="font-size:13px;color:#a1a1aa;line-height:1.5">Paste this server's public HTTPS URL into <strong>Voxtrona Desktop → Mobile Sync</strong> to generate a QR Code for <strong>Voxtrona Mobile</strong>.</p>
<p style="font-size:12px;color:#71717a">Health endpoint: <code>/health</code> • WebSocket: <code>/ws</code></p>
</div></body></html>`);
  });

  // Health check
  app.get("/health", (_req, res) => {
    res.json({
      ok: true,
      service: "voxtrona-relay",
      version: "1.0.0",
      uptime_secs: Math.floor(process.uptime()),
      active_rooms: clientsByRoom.size,
    });
  });

  // Desktop creates/refreshes a QR pairing code
  app.post("/api/pair/create", (req, res) => {
    const { room_id, desktop_token, desktop_name } = req.body || {};
    const session = store.createPairingSession({
      room_id: typeof room_id === "string" ? room_id : undefined,
      desktop_token: typeof desktop_token === "string" ? desktop_token : undefined,
      desktop_name: typeof desktop_name === "string" ? desktop_name : undefined,
    });
    res.json(session);
  });

  // Mobile claims a QR pairing code
  app.post("/api/pair/claim", (req, res) => {
    const { room_id, pair_code, device_name, platform } = req.body || {};
    if (typeof pair_code !== "string" || !pair_code.trim()) {
      res.status(400).json({ error: "pair_code is required" });
      return;
    }

    const result = store.claimPairingCode({
      room_id: typeof room_id === "string" ? room_id : undefined,
      pair_code,
      device_name: typeof device_name === "string" ? device_name : undefined,
      platform: typeof platform === "string" ? platform : undefined,
    });

    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    // Notify Desktop immediately that a new mobile device paired
    broadcastToRoom(
      result.room_id,
      {
        type: "device_paired",
        device: {
          device_id: result.device.device_id,
          name: result.device.name,
          platform: result.device.platform,
          paired_at: result.device.paired_at,
          last_seen: result.device.last_seen,
          online: false,
        },
      },
      (c) => c.role === "desktop"
    );

    res.json({
      room_id: result.room_id,
      desktop_name: result.desktop_name,
      device_id: result.device.device_id,
      device_token: result.device.token,
    });
  });

  // List paired devices & presence
  app.get("/api/devices", (req, res) => {
    const auth = extractAuth(req);
    if (!auth.valid || !auth.room) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const onlineIds = onlineMobileIds(auth.room.room_id);
    res.json({
      room_id: auth.room.room_id,
      desktop_name: auth.room.desktop_name,
      desktop_online: isDesktopOnline(auth.room.room_id),
      last_desktop_seen: auth.room.last_desktop_seen,
      devices: auth.room.devices.map((d) => ({
        device_id: d.device_id,
        name: d.name,
        platform: d.platform,
        paired_at: d.paired_at,
        last_seen: d.last_seen,
        online: onlineIds.has(d.device_id),
      })),
    });
  });

  // Revoke/unpair a mobile device
  app.delete("/api/devices/:deviceId", (req, res) => {
    const auth = extractAuth(req);
    if (!auth.valid || !auth.room) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const { deviceId } = req.params;
    if (auth.role === "mobile" && auth.device?.device_id !== deviceId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const removed = store.revokeDevice(auth.room.room_id, deviceId);
    if (!removed) {
      res.status(404).json({ error: "Device not found" });
      return;
    }

    // Disconnect revoked mobile sockets
    const set = clientsByRoom.get(auth.room.room_id);
    if (set) {
      for (const c of set) {
        if (c.role === "mobile" && c.deviceId === deviceId) {
          c.ws.close(4001, "Device unpaired");
        }
      }
    }

    broadcastToRoom(auth.room.room_id, { type: "device_revoked", device_id: deviceId });
    res.json({ ok: true });
  });

  // Cloud Library Snapshot GET
  app.get("/api/sync", (req, res) => {
    const auth = extractAuth(req);
    if (!auth.valid || !auth.room) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    res.json({
      room_id: auth.room.room_id,
      snapshot: auth.room.snapshot,
    });
  });

  // Cloud Library Snapshot PUT (merge or replace)
  app.put("/api/sync", (req, res) => {
    const auth = extractAuth(req);
    if (!auth.valid || !auth.room) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const mode = req.body?.mode === "replace" ? "replace" : "merge";
    const incoming = req.body?.snapshot || req.body || {};
    const updated = store.mergeSnapshot(auth.room.room_id, incoming, mode);
    if (!updated) {
      res.status(404).json({ error: "Room not found" });
      return;
    }

    // Notify peers in the room to pull latest snapshot
    broadcastToRoom(auth.room.room_id, {
      type: "sync_updated",
      updated_at: updated.updated_at,
      source_role: auth.role,
    });

    res.json({ ok: true, snapshot: updated });
  });

  // YouTube Music Search Proxy (for standalone Mobile playback & Remote Queue)
  app.get("/api/yt/search", async (req, res) => {
    const q = String(req.query.q || "").trim();
    if (!q) {
      res.json({ items: [] });
      return;
    }
    try {
      const items = await searchYtMusic(q);
      res.json({ items });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : "Search failed" });
    }
  });

  // YouTube Music Audio Stream Proxy (for standalone Mobile HTML5 audio)
  app.get("/api/yt/stream", async (req, res) => {
    const videoId = String(req.query.videoId || "").trim();
    if (!videoId) {
      res.status(400).json({ error: "videoId is required" });
      return;
    }
    try {
      const resolved = await resolveYtAudioStream(videoId);
      const range = req.headers.range;
      const upstream = await fetch(resolved.url, {
        headers: range ? { Range: range } : undefined,
      });

      if (!upstream.ok && upstream.status !== 206) {
        res.status(502).json({ error: `Upstream audio returned ${upstream.status}` });
        return;
      }

      res.status(upstream.status);
      res.setHeader("Content-Type", upstream.headers.get("content-type") || resolved.mimeType);
      const len = upstream.headers.get("content-length");
      if (len) res.setHeader("Content-Length", len);
      const contentRange = upstream.headers.get("content-range");
      if (contentRange) res.setHeader("Content-Range", contentRange);
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Cache-Control", "no-store");

      if (!upstream.body) {
        res.end();
        return;
      }

      const reader = upstream.body.getReader();
      req.on("close", () => {
        reader.cancel().catch(() => {});
      });

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!res.write(value)) {
          await new Promise<void>((resolve) => res.once("drain", resolve));
        }
      }
      res.end();
    } catch (err) {
      if (!res.headersSent) {
        res.status(502).json({ error: err instanceof Error ? err.message : "Stream failed" });
      } else {
        res.end();
      }
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (ws, req) => {
    const url = new URL(req.url || "/ws", "http://localhost");
    const roomId = url.searchParams.get("room") || "";
    const token = url.searchParams.get("token") || "";
    const roleParam = url.searchParams.get("role") as "desktop" | "mobile" | null;

    const auth = store.authenticate(roomId, token, roleParam || undefined);
    if (!auth.valid || !auth.room || !auth.role) {
      ws.close(4003, "Unauthorized");
      return;
    }

    const meta: ClientMeta = {
      ws,
      roomId: auth.room.room_id,
      role: auth.role,
      deviceId: auth.device?.device_id,
      deviceName: auth.device?.name || auth.room.desktop_name,
      isAlive: true,
    };

    const roomClients = getRoomClients(meta.roomId);
    roomClients.add(meta);

    // Send initial hello + presence
    ws.send(
      JSON.stringify({
        type: "hello",
        room_id: meta.roomId,
        role: meta.role,
        desktop_online: isDesktopOnline(meta.roomId),
        desktop_name: auth.room.desktop_name,
      })
    );

    // If mobile connected and we have cached desktop state, send immediately
    if (meta.role === "mobile" && lastDesktopStateByRoom.has(meta.roomId)) {
      ws.send(
        JSON.stringify({
          type: "desktop_state",
          payload: lastDesktopStateByRoom.get(meta.roomId),
        })
      );
    }

    // Broadcast presence change
    broadcastToRoom(
      meta.roomId,
      {
        type: "presence",
        desktop_online: isDesktopOnline(meta.roomId),
        online_mobile_ids: Array.from(onlineMobileIds(meta.roomId)),
      },
      (c) => c !== meta
    );

    ws.on("pong", () => {
      meta.isAlive = true;
    });

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; payload?: unknown; cmd?: unknown };
        if (msg.type === "ping") {
          ws.send(JSON.stringify({ type: "pong", ts: Date.now() }));
          return;
        }

        if (meta.role === "desktop" && msg.type === "desktop_state") {
          lastDesktopStateByRoom.set(meta.roomId, msg.payload);
          broadcastToRoom(
            meta.roomId,
            { type: "desktop_state", payload: msg.payload },
            (c) => c.role === "mobile"
          );
          return;
        }

        if (meta.role === "mobile" && msg.type === "remote_cmd") {
          broadcastToRoom(
            meta.roomId,
            {
              type: "remote_cmd",
              from_device_id: meta.deviceId,
              from_device_name: meta.deviceName,
              cmd: msg.cmd ?? msg.payload,
            },
            (c) => c.role === "desktop"
          );
          return;
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on("close", () => {
      roomClients.delete(meta);
      if (roomClients.size === 0) {
        clientsByRoom.delete(meta.roomId);
      }
      broadcastToRoom(meta.roomId, {
        type: "presence",
        desktop_online: isDesktopOnline(meta.roomId),
        online_mobile_ids: Array.from(onlineMobileIds(meta.roomId)),
      });
    });
  });

  // Heartbeat keep-alive every 25s for cellular/NAT networks
  const heartbeat = setInterval(() => {
    for (const set of clientsByRoom.values()) {
      for (const client of set) {
        if (!client.isAlive) {
          client.ws.terminate();
          continue;
        }
        client.isAlive = false;
        client.ws.ping();
      }
    }
  }, 25000);

  server.on("close", () => {
    clearInterval(heartbeat);
    store.flushNow();
  });

  return { app, server, wss, store };
}
