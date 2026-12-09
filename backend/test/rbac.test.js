const test = require("node:test");
const assert = require("node:assert/strict");
const { setup, call, tokenFor, db } = require("./helpers");

setup();

test("sesi: me, token palsu/kedaluwarsa ditolak, logout mencabut token", async () => {
  assert.equal((await call("/api/auth/me", { email: null })).status, 401);
  assert.equal((await call("/api/auth/me", { email: null, token: "a".repeat(64) })).status, 401);
  assert.equal((await call("/api/auth/me", { email: null, token: "bukan-token" })).status, 401);

  const token = await tokenFor("sesi@b.com");
  const me = await (await call("/api/auth/me", { email: null, token })).json();
  assert.equal(me.email, "sesi@b.com");
  assert.equal(me.role, "user");

  db.prepare("UPDATE sessions SET expires_at = '2000-01-01T00:00:00.000Z' WHERE email = ?").run("sesi@b.com");
  assert.equal((await call("/api/auth/me", { email: null, token })).status, 401);

  // Header lama X-User-Email tidak lagi diterima
  const legacy = await call("/api/konsultasi", { email: null, method: "POST", headers: { "X-User-Email": "a@b.com" }, body: {} });
  assert.equal(legacy.status, 401);
});

test("logout mencabut token", async () => {
  const login = await (await call("/api/auth/login", {
    email: null, method: "POST", body: { username: "sesi0", password: "rahasia123" },
  })).json();
  assert.equal((await call("/api/auth/logout", { email: null, token: login.token, method: "POST" })).status, 204);
  assert.equal((await call("/api/auth/me", { email: null, token: login.token })).status, 401);
});

test("RBAC: hanya admin yang boleh mengubah role", async () => {
  await tokenFor("budi@b.com");
  const asUser = await call("/api/users/budi@b.com/role", { email: "biasa@b.com", method: "PATCH", body: { role: "teknisi" } });
  assert.equal(asUser.status, 403);
  assert.equal((await call("/api/users/budi@b.com/role", { email: null, method: "PATCH", body: { role: "teknisi" } })).status, 401);

  const asAdmin = (body, who = "budi@b.com") =>
    call(`/api/users/${who}/role`, { email: "admin@b.com", role: "admin", method: "PATCH", body });
  assert.equal((await asAdmin({ role: "superuser" })).status, 400);
  assert.equal((await asAdmin({ role: "teknisi" }, "tidakada@b.com")).status, 404);
  assert.equal((await asAdmin({ role: "admin" }, "admin@b.com")).status, 400);
  const ok = await asAdmin({ role: "teknisi" });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).role, "teknisi");
  assert.equal((await (await call("/api/auth/me", { email: "budi@b.com" })).json()).role, "teknisi");
});

test("kategori: publik baca, hanya teknisi/admin tulis, hapus hanya admin", async () => {
  const list = await (await call("/api/kategori", { email: null })).json();
  assert.ok(list.length >= 6 && list.some((k) => k.slug === "tidak-mau-menyala"));

  const body = { nama: "Keyboard rusak", deskripsi: "Tombol tidak berfungsi" };
  assert.equal((await call("/api/kategori", { email: null, method: "POST", body })).status, 401);
  assert.equal((await call("/api/kategori", { email: "u@b.com", method: "POST", body })).status, 403);

  const created = await call("/api/kategori", { email: "t@b.com", role: "teknisi", method: "POST", body });
  assert.equal(created.status, 201);
  const k = await created.json();
  assert.equal(k.slug, "keyboard-rusak");
  assert.equal(k.jumlahVideo, 0);
  assert.equal((await call("/api/kategori", { email: "t@b.com", method: "POST", body })).status, 409);
  assert.equal((await call("/api/kategori", { email: "t@b.com", method: "POST", body: { nama: "x" } })).status, 400);

  const updated = await call(`/api/kategori/${k.id}`, { email: "t@b.com", method: "PUT", body: { nama: "Keyboard", deskripsi: "" } });
  assert.equal((await updated.json()).nama, "Keyboard");
  assert.equal((await call(`/api/kategori/${k.id}`, { email: "t@b.com", method: "DELETE" })).status, 403);
  assert.equal((await call(`/api/kategori/${k.id}`, { email: "admin@b.com", role: "admin", method: "DELETE" })).status, 204);
  assert.equal((await call(`/api/kategori/${k.id}`, { email: null })).status, 404);
  assert.equal((await call("/api/kategori/abc", { email: null })).status, 400);
});

test("video: CRUD, validasi URL, filter, dan perlindungan hapus kategori", async () => {
  const tek = { email: "t@b.com", role: "teknisi" };
  const good = { kategoriId: 1, judul: "Cara reset BIOS", url: "https://www.youtube.com/watch?v=abc123", device: "laptop" };

  assert.equal((await call("/api/video", { email: "u@b.com", method: "POST", body: good })).status, 403);
  for (const url of ["http://www.youtube.com/watch?v=1", "https://evil.example/x", "javascript:alert(1)", "https://user:pw@youtube.com/x", "bukan url", 42]) {
    const res = await call("/api/video", { ...tek, method: "POST", body: { ...good, url } });
    assert.equal(res.status, 400, String(url));
    assert.ok((await res.json()).fields.url);
  }
  assert.equal((await call("/api/video", { ...tek, method: "POST", body: { ...good, kategoriId: 999 } })).status, 400);
  assert.equal((await call("/api/video", { ...tek, method: "POST", body: { ...good, device: "toaster" } })).status, 400);

  const created = await call("/api/video", { ...tek, method: "POST", body: good });
  assert.equal(created.status, 201);
  const video = await created.json();
  assert.equal(video.kategori, "Tidak mau menyala");
  assert.equal(video.createdBy, "t@b.com");

  const byCat = await (await call("/api/video?kategori=1", { email: null })).json();
  assert.equal(byCat.items.length, 1);
  assert.equal((await (await call("/api/video?q=bios", { email: null })).json()).items.length, 1);
  assert.equal((await (await call("/api/video?q=100%25", { email: null })).json()).items.length, 0);
  assert.equal((await (await call("/api/video?kategori=2", { email: null })).json()).items.length, 0);
  assert.equal((await call("/api/video?device=toaster", { email: null })).status, 400);

  // kategori yang masih punya video tidak bisa dihapus
  assert.equal((await call("/api/kategori/1", { email: "admin@b.com", role: "admin", method: "DELETE" })).status, 409);

  const put = await call(`/api/video/${video.id}`, { ...tek, method: "PUT", body: { ...good, judul: "Reset BIOS laptop", device: null } });
  assert.equal((await put.json()).judul, "Reset BIOS laptop");
  assert.equal((await call(`/api/video/${video.id}`, { ...tek, method: "DELETE" })).status, 204);
  assert.equal((await call(`/api/video/${video.id}`, { email: null })).status, 404);
});
