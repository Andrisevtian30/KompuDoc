const test = require("node:test");
const assert = require("node:assert/strict");
const { setup, call, db } = require("./helpers");

// Stub pencarian internet agar test tidak bergantung pada jaringan
const troubleshoot = require("../src/troubleshoot");
troubleshoot.searchSolutions = async (q) => [{ title: "T " + q, solution: "S", score: 1, source: "Super User", url: "http://x" }];

setup();

const laptopForm = {
  merek_model: "Asus VivoBook", os: "Windows 11", gejala: "Lambat / hang",
  masalah: "Sangat lambat saat membuka aplikasi", sejak_kapan: "Beberapa hari",
};

test("daftar perangkat dan form per perangkat", async () => {
  const devices = await (await call("/api/konsultasi/devices", { email: null })).json();
  assert.ok(devices.some((d) => d.key === "laptop"));
  const form = await (await call("/api/konsultasi/devices/printer/form", { email: null })).json();
  assert.ok(form.questions.some((q) => q.id === "koneksi"));
  assert.equal((await call("/api/konsultasi/devices/__proto__/form", { email: null })).status, 404);
});

test("akun: daftar, login, dan validasi kredensial", async () => {
  const credentials = { email: "akun@kompudoc.test", username: "akunbaru", password: "rahasia123" };
  const registered = await call("/api/auth/register", { method: "POST", email: null, body: credentials });
  assert.equal(registered.status, 201);
  const reg = await registered.json();
  assert.equal(reg.email, credentials.email);
  assert.equal(reg.role, "user");
  assert.match(reg.token, /^[0-9a-f]{64}$/);
  // Token tidak disimpan sebagai teks asli
  assert.equal(db.prepare("SELECT 1 FROM sessions WHERE token_hash = ?").get(reg.token), undefined);
  const stored = db.prepare("SELECT password_hash FROM users WHERE email = ?").get(credentials.email);
  assert.notEqual(stored.password_hash, credentials.password);

  const duplicate = await call("/api/auth/register", { method: "POST", email: null, body: credentials });
  assert.equal(duplicate.status, 409);

  const loggedIn = await call("/api/auth/login", { method: "POST", email: null, body: credentials });
  assert.equal(loggedIn.status, 200);
  const login = await loggedIn.json();
  assert.equal(login.username, credentials.username);
  assert.equal(login.role, "user");
  assert.ok(login.token && login.expiresAt);

  const usernameLogin = await call("/api/auth/login", {
    method: "POST", email: null, body: { username: credentials.username, password: credentials.password },
  });
  assert.equal(usernameLogin.status, 200);
  assert.equal((await usernameLogin.json()).email, credentials.email);

  const wrongPassword = await call("/api/auth/login", {
    method: "POST", email: null, body: { ...credentials, password: "passwordsalah" },
  });
  assert.equal(wrongPassword.status, 401);

  const invalid = await call("/api/auth/register", {
    method: "POST", email: null, body: { ...credentials, email: "bukan-email" },
  });
  assert.equal(invalid.status, 400);
});

test("konsultasi: validasi, simpan, dan akses per pengguna", async () => {
  assert.equal((await call("/api/konsultasi", { method: "POST", email: null, body: {} })).status, 401);
  assert.equal((await call("/api/konsultasi", { method: "POST", body: { device: "toaster" } })).status, 400);

  const bad = await call("/api/konsultasi", { method: "POST", body: { device: "laptop", answers: { os: "Amiga" } } });
  assert.equal(bad.status, 400);
  const { fields } = await bad.json();
  assert.equal(fields.os, "Pilihan tidak valid.");
  assert.equal(fields.masalah, "Wajib diisi.");

  const ok = await call("/api/konsultasi", { method: "POST", body: { device: "laptop", answers: laptopForm } });
  assert.equal(ok.status, 201);
  const ticket = await ok.json();
  assert.equal(ticket.status, "open");
  assert.equal(ticket.answers.os, "Windows 11");

  assert.equal((await call(`/api/konsultasi/${ticket.id}`)).status, 200);
  assert.equal((await call(`/api/konsultasi/${ticket.id}`, { email: "lain@b.com" })).status, 404);
});

test("troubleshooting: validasi dan hasil", async () => {
  assert.equal((await call("/api/troubleshooting?q=a")).status, 400);
  assert.equal((await call("/api/troubleshooting?q=wifi lambat&device=toaster")).status, 400);
  const res = await call("/api/troubleshooting?q=tidak mau menyala&device=laptop");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.results.length, 1);
});

test("riwayat: hanya milik pengguna, gabungan, bisa difilter", async () => {
  const email = "riwayat@b.com";
  await call("/api/konsultasi", { email, method: "POST", body: { device: "laptop", answers: laptopForm } });
  await call("/api/troubleshooting?q=layar berkedip&device=monitor", { email });

  const all = await (await call("/api/riwayat", { email })).json();
  assert.deepEqual(all.items.map((i) => i.type).sort(), ["konsultasi", "troubleshooting"]);

  const only = await (await call("/api/riwayat?type=troubleshooting", { email })).json();
  assert.equal(only.items.length, 1);
  assert.equal(only.items[0].query, "layar berkedip");

  const other = await (await call("/api/riwayat", { email: "kosong@b.com" })).json();
  assert.equal(other.items.length, 0);
  assert.equal((await call("/api/riwayat?type=x", { email })).status, 400);
});
