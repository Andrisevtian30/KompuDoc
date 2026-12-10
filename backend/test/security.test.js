const test = require("node:test");
const assert = require("node:assert/strict");
const { setup, call, db } = require("./helpers");

setup();

const form = {
  merek_model: "Asus VivoBook", os: "Windows 11", gejala: "Lambat / hang",
  masalah: "Sangat lambat saat membuka aplikasi", sejak_kapan: "Beberapa hari",
};
const user = { email: "pemilik@b.com" };
const tek = { email: "tek@b.com", role: "teknisi" };

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)]);
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP"), Buffer.alloc(16)]);

async function assignedTiket() {
  const id = (await (await call("/api/konsultasi", { ...user, method: "POST", body: { device: "laptop", answers: form } })).json()).id;
  await call(`/api/tiket/${id}/ambil`, { ...tek, method: "POST" });
  return id;
}
const upload = (id, who, rawBody, type, nama) =>
  call(`/api/tiket/${id}/lampiran${nama ? `?nama=${encodeURIComponent(nama)}` : ""}`, { ...who, method: "POST", rawBody, type });

test("header keamanan ada di setiap respons, termasuk error", async () => {
  for (const path of ["/api/kategori", "/api/tidak-ada", "/api/auth/me"]) {
    const res = await call(path, { email: null });
    assert.equal(res.headers.get("x-content-type-options"), "nosniff", path);
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("referrer-policy"), "no-referrer");
    assert.match(res.headers.get("content-security-policy"), /default-src 'none'/);
    assert.equal(res.headers.get("cache-control"), "no-store");
  }
});

test("CORS: preflight mengizinkan Authorization dan PATCH/DELETE", async () => {
  const res = await call("/api/video", { email: null, method: "OPTIONS" });
  assert.equal(res.status, 204);
  assert.match(res.headers.get("access-control-allow-headers"), /Authorization/);
  assert.match(res.headers.get("access-control-allow-methods"), /DELETE/);
});

test("body: JSON terlalu besar ditolak 413, JSON rusak 400", async () => {
  const big = await call("/api/auth/login", { email: null, method: "POST", rawBody: JSON.stringify({ p: "x".repeat(30000) }) });
  assert.equal(big.status, 413);
  assert.equal((await call("/api/auth/login", { email: null, method: "POST", rawBody: "{bukan json" })).status, 400);
});

test("lampiran: screenshot dan log valid diterima, terhubung ke tiket", async () => {
  const id = await assignedTiket();
  const png = await upload(id, user, PNG, "image/png", "../../etc/passwd<script>.png");
  assert.equal(png.status, 201);
  const meta = await png.json();
  assert.equal(meta.tipe, "image/png");
  assert.equal(meta.ukuran, PNG.length);
  assert.ok(!/[\/<>]/.test(meta.nama), meta.nama); // nama dibersihkan
  assert.equal((await upload(id, tek, JPG, "image/jpeg")).status, 201);
  assert.equal((await upload(id, user, WEBP, "image/webp")).status, 201);
  const log = await upload(id, user, "BSOD 0x0000007E\nDRIVER_IRQL_NOT_LESS_OR_EQUAL\n", "text/plain", "crash.log");
  assert.equal(log.status, 201);

  const list = await (await call(`/api/tiket/${id}/lampiran`, tek)).json();
  assert.equal(list.length, 4);

  const dl = await call(`/api/lampiran/${meta.id}`, tek);
  assert.equal(dl.status, 200);
  assert.equal(dl.headers.get("content-type"), "image/png");
  assert.match(dl.headers.get("content-disposition"), /^attachment;/);
  assert.match(dl.headers.get("content-security-policy"), /sandbox/);
  assert.equal(dl.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(Buffer.from(await dl.arrayBuffer()), PNG);
});

test("lampiran: jenis palsu, SVG/HTML, ukuran, dan akses ditolak", async () => {
  const id = await assignedTiket();
  assert.equal((await upload(id, user, Buffer.from("<script>alert(1)</script>"), "image/png")).status, 400); // isi bukan PNG
  assert.equal((await upload(id, user, JPG, "image/png")).status, 400); // JPEG berlabel PNG
  assert.equal((await upload(id, user, "<svg onload=alert(1)>", "image/svg+xml")).status, 415);
  assert.equal((await upload(id, user, "<html>", "text/html")).status, 415);
  assert.equal((await upload(id, user, "MZ\u0000\u0001 binary", "text/plain")).status, 400); // NUL
  assert.equal((await upload(id, user, Buffer.from([0xff, 0xfe, 0xfd]), "text/plain")).status, 400); // bukan UTF-8
  assert.equal((await upload(id, user, "", "text/plain")).status, 400);
  assert.equal((await upload(id, user, "x".repeat(200 * 1024 + 1), "text/plain")).status, 413);
  assert.equal((await upload(id, user, Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]), "image/png")).status, 413);

  assert.equal((await upload(id, { email: null }, PNG, "image/png")).status, 401);
  assert.equal((await upload(id, { email: "asing@b.com" }, PNG, "image/png")).status, 404);
  const ok = await (await upload(id, user, PNG, "image/png")).json();
  assert.equal((await call(`/api/lampiran/${ok.id}`, { email: "asing@b.com" })).status, 404);
  assert.equal((await call(`/api/tiket/${id}/lampiran`, { email: "asing@b.com" })).status, 404);
  assert.equal((await call("/api/lampiran/9999", user)).status, 404);
  assert.equal((await call("/api/lampiran/abc", user)).status, 400);
});

test("lampiran: maksimal 10 per tiket dan tidak untuk tiket tertutup", async () => {
  const id = await assignedTiket();
  for (let i = 0; i < 10; i++) assert.equal((await upload(id, user, `log ${i}`, "text/plain")).status, 201);
  assert.equal((await upload(id, user, "log 11", "text/plain")).status, 409);
  await call(`/api/tiket/${id}/tutup`, { ...user, method: "POST" });
  assert.equal((await upload(id, user, "log", "text/plain")).status, 409);
});

test("sesi: maksimal 10 sesi aktif per akun", async () => {
  const email = "banyaksesi@b.com";
  await call("/api/auth/register", { email: null, method: "POST", body: { email, username: "banyaksesi", password: "rahasia123" } });
  for (let i = 0; i < 14; i++) {
    await call("/api/auth/login", { email: null, method: "POST", body: { username: "banyaksesi", password: "rahasia123" } });
  }
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sessions WHERE email = ?").get(email).n, 10);
});

test("health check publik", async () => {
  const res = await call("/api/health", { email: null });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
});
