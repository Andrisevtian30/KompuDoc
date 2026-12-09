// WebSocket live chat: GET /ws?tiket=<id>, lalu pesan pertama {"type":"auth","token":"..."} dalam 5 detik.
// Token tidak ditaruh di URL agar tidak masuk log. Pesan baru dari REST maupun WebSocket disiarkan ke ruang tiket.
const { WebSocketServer } = require("ws");
const db = require("./db");
const config = require("./config");
const chat = require("./chat");
const { authenticateToken } = require("./http");

const rooms = new Map(); // tiketId -> Set<WebSocket>
const AUTH_TIMEOUT_MS = 5000;
const RATE_WINDOW_MS = 10000;
const RATE_MAX = 10;

function publish(tiketId, event) {
  const data = JSON.stringify(event);
  for (const ws of rooms.get(tiketId) || []) if (ws.readyState === ws.OPEN) ws.send(data);
}

function leave(ws) {
  const room = rooms.get(ws.tiketId);
  if (room) { room.delete(ws); if (!room.size) rooms.delete(ws.tiketId); }
}

function attach(server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 });

  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url, "http://localhost");
    const originOk = config.corsOrigins.includes("*") || config.originAllowed(req.headers.origin);
    if (url.pathname !== "/ws" || !originOk) { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => onConnection(ws, Number(url.searchParams.get("tiket"))));
  });

  function onConnection(ws, tiketId) {
    let user = null;
    let sent = [];
    const fail = (code, reason) => ws.close(code, reason);
    const timer = setTimeout(() => !user && fail(4401, "auth timeout"), AUTH_TIMEOUT_MS);
    ws.on("close", () => { clearTimeout(timer); if (user) leave(ws); });
    ws.on("error", () => ws.terminate());

    ws.on("message", (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return fail(4400, "invalid json"); }
      if (!msg || typeof msg !== "object") return fail(4400, "invalid message");

      if (!user) {
        if (msg.type !== "auth") return fail(4401, "auth required");
        try {
          user = authenticateToken(msg.token);
          chat.loadTiket(tiketId, user);
        } catch { return fail(4401, "unauthorized"); }
        clearTimeout(timer);
        ws.tiketId = tiketId;
        if (!rooms.has(tiketId)) rooms.set(tiketId, new Set());
        rooms.get(tiketId).add(ws);
        const tiket = db.prepare("SELECT status FROM konsultasi WHERE id = ?").get(tiketId);
        return ws.send(JSON.stringify({ type: "ready", status: tiket.status, messages: chat.listPesan(tiketId) }));
      }

      if (msg.type !== "message") return;
      const now = Date.now();
      sent = sent.filter((t) => now - t < RATE_WINDOW_MS);
      if (sent.length >= RATE_MAX) return ws.send(JSON.stringify({ type: "error", error: "Terlalu banyak pesan. Coba lagi sebentar." }));
      sent.push(now);
      try {
        const tiket = chat.loadTiket(tiketId, user, { write: true });
        publish(tiketId, { type: "message", ...chat.addPesan(tiket, user, msg.teks) });
      } catch (err) {
        ws.send(JSON.stringify({ type: "error", error: err.message }));
      }
    });
  }
  return wss;
}

module.exports = { attach, publish };
