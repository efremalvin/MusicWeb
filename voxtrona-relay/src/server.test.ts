import test from "node:test";
import assert from "node:assert/strict";
import { AddressInfo } from "node:net";
import { WebSocket } from "ws";
import { createRelayServer } from "./server.js";

function waitForMessage(ws: WebSocket, predicate: (msg: Record<string, unknown>) => boolean, timeoutMs = 3000) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timed out waiting for WS message")), timeoutMs);
    const handler = (raw: WebSocket.RawData) => {
      const parsed = JSON.parse(raw.toString()) as Record<string, unknown>;
      if (predicate(parsed)) {
        clearTimeout(timer);
        ws.off("message", handler);
        resolve(parsed);
      }
    };
    ws.on("message", handler);
  });
}

test("QR pairing, WebSocket remote relay, and library snapshot sync", async () => {
  const { server } = createRelayServer({ persistPath: null });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Health check
    const health = await fetch(`${baseUrl}/health`).then((r) => r.json());
    assert.equal(health.ok, true);

    // 2. Desktop creates pairing QR session
    const pairSession = await fetch(`${baseUrl}/api/pair/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ desktop_name: "Studio PC" }),
    }).then((r) => r.json());

    assert.ok(pairSession.room_id);
    assert.ok(pairSession.desktop_token);
    assert.equal(pairSession.pair_code.length, 6);

    // 3. Mobile claims pairing code
    const claimed = await fetch(`${baseUrl}/api/pair/claim`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        room_id: pairSession.room_id,
        pair_code: pairSession.pair_code,
        device_name: "Pixel 9",
        platform: "android",
      }),
    }).then((r) => r.json());

    assert.ok(claimed.device_id);
    assert.ok(claimed.device_token);
    assert.equal(claimed.desktop_name, "Studio PC");

    // Reusing one-time code must fail
    const reuseResp = await fetch(`${baseUrl}/api/pair/claim`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        room_id: pairSession.room_id,
        pair_code: pairSession.pair_code,
      }),
    });
    assert.equal(reuseResp.status, 400);

    // 4. Connect Desktop & Mobile over WebSocket
    const desktopWs = new WebSocket(
      `ws://127.0.0.1:${port}/ws?room=${pairSession.room_id}&token=${pairSession.desktop_token}&role=desktop`
    );
    await waitForMessage(desktopWs, (m) => m.type === "hello");

    const mobileWs = new WebSocket(
      `ws://127.0.0.1:${port}/ws?room=${pairSession.room_id}&token=${claimed.device_token}&role=mobile`
    );
    const mobileHello = await waitForMessage(mobileWs, (m) => m.type === "hello");
    assert.equal(mobileHello.desktop_online, true);

    // 5. Desktop broadcasts now_playing -> Mobile receives it
    const statePromise = waitForMessage(mobileWs, (m) => m.type === "desktop_state");
    desktopWs.send(
      JSON.stringify({
        type: "desktop_state",
        payload: { is_playing: true, title: "Bohemian Rhapsody", artist: "Queen" },
      })
    );
    const stateMsg = await statePromise;
    assert.equal((stateMsg.payload as { title: string }).title, "Bohemian Rhapsody");

    // 6. Mobile sends remote_cmd -> Desktop receives it
    const cmdPromise = waitForMessage(desktopWs, (m) => m.type === "remote_cmd");
    mobileWs.send(JSON.stringify({ type: "remote_cmd", cmd: { action: "pause" } }));
    const cmdMsg = await cmdPromise;
    assert.equal((cmdMsg.cmd as { action: string }).action, "pause");

    // 7. Library snapshot sync
    const syncPut = await fetch(`${baseUrl}/api/sync`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-voxtrona-room": pairSession.room_id,
        Authorization: `Bearer ${pairSession.desktop_token}`,
      },
      body: JSON.stringify({
        mode: "replace",
        snapshot: {
          favorites: [
            { id: "t1", title: "Hotel California", artist: "Eagles", album: "Hotel California", duration_secs: 391 },
          ],
          playlists: [],
          history: [],
          dsp_presets: [],
          custom_radio: [],
        },
      }),
    }).then((r) => r.json());
    assert.equal(syncPut.ok, true);

    const syncGet = await fetch(`${baseUrl}/api/sync`, {
      headers: {
        "x-voxtrona-room": pairSession.room_id,
        Authorization: `Bearer ${claimed.device_token}`,
      },
    }).then((r) => r.json());
    assert.equal(syncGet.snapshot.favorites.length, 1);
    assert.equal(syncGet.snapshot.favorites[0].title, "Hotel California");

    desktopWs.close();
    mobileWs.close();
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
