// Pembantu test: server di port acak dengan database in-memory, dan klien ber-token.
process.env.DB_FILE = ":memory:";
// Batas laju dilonggarkan untuk test lain; rate.test.js menimpanya sebelum require helper ini.
process.env.RATE_LIMIT_PER_MIN ??= "100000";
process.env.AUTH_RATE_LIMIT ??= "100000";
process.env.LOGIN_MAX_FAILS ??= "100000";
const test = require("node:test");
const db = require("../src/db");
const app = require("../src/app");
const realtime = require("../src/realtime");

let server, base;
const tokens = new Map();

function setup() {
  test.before(async () => {
    await new Promise((r) => { server = app.listen(0, r); });
    realtime.attach(server);
    base = `http://localhost:${server.address().port}`;
  });
  test.after(() => server.close());
}

// Daftarkan akun (sekali per email) dan kembalikan token-nya. role != "user" diatur lewat database.
async function tokenFor(email, role = "user") {
  if (!tokens.has(email)) {
    const username = email.split("@")[0].replace(/[^a-z0-9]/gi, "").padEnd(3, "x").slice(0, 28) + tokens.size;
    const res = await fetch(base + "/api/auth/register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, username, password: "rahasia123" }),
    });
    tokens.set(email, (await res.json()).token);
  }
  if (role !== "user") db.prepare("UPDATE users SET role = ? WHERE email = ?").run(role, email);
  return tokens.get(email);
}

// email: pengguna yang login (null = tanpa login); token menimpa email bila diberikan.
async function call(path, { email = "a@b.com", role, token, method = "GET", body, headers, rawBody, type } = {}) {
  const bearer = token ?? (email ? await tokenFor(email, role) : null);
  return fetch(base + path, {
    method,
    headers: { "Content-Type": type || "application/json", ...(bearer && { Authorization: `Bearer ${bearer}` }), ...headers },
    body: rawBody ?? (body && JSON.stringify(body)),
  });
}

const wsUrl = (tiketId) => `ws://localhost:${server.address().port}/ws?tiket=${tiketId}`;

module.exports = { setup, call, tokenFor, wsUrl, db };
