// Batas laju diset rendah sebelum modul lain dimuat (proses test terpisah).
process.env.RATE_LIMIT_PER_MIN = "40";
process.env.AUTH_RATE_LIMIT = "8";
process.env.LOGIN_MAX_FAILS = "3";
const test = require("node:test");
const assert = require("node:assert/strict");
const { setup, call } = require("./helpers");

setup();

const login = (username, password, extra) =>
  call("/api/auth/login", { email: null, method: "POST", body: { username, password }, ...extra });

test("login: dikunci setelah 3 kali gagal, termasuk dengan password benar", async () => {
  const reg = await call("/api/auth/register", { email: null, method: "POST", body: { email: "kunci@b.com", username: "kunci", password: "rahasia123" } });
  assert.equal(reg.status, 201);
  for (let i = 0; i < 3; i++) assert.equal((await login("kunci", "salahsalah")).status, 401);
  const locked = await login("kunci", "rahasia123");
  assert.equal(locked.status, 429);
  assert.ok(Number(locked.headers.get("retry-after")) > 0);
});

test("auth: batas per IP untuk login+register menghasilkan 429 + Retry-After", async () => {
  let last;
  for (let i = 0; i < 10; i++) last = await login(`orang${i}x`, "salahsalah");
  assert.equal(last.status, 429);
  assert.ok(Number(last.headers.get("retry-after")) > 0);
  assert.equal((await last.json()).error.includes("Terlalu banyak"), true);
});

test("umum: batas permintaan per menit per IP", async () => {
  let blocked = 0;
  for (let i = 0; i < 60; i++) if ((await call("/api/kategori", { email: null })).status === 429) blocked++;
  assert.ok(blocked > 0);
});
