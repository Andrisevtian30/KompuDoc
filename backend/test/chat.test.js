const test = require("node:test");
const assert = require("node:assert/strict");
const { setup, call, tokenFor, wsUrl } = require("./helpers");

setup();

const form = {
  merek_model: "Asus VivoBook", os: "Windows 11", gejala: "Lambat / hang",
  masalah: "Sangat lambat saat membuka aplikasi", sejak_kapan: "Beberapa hari",
};
const user = { email: "pemilik@b.com" };
const tek = { email: "tek1@b.com", role: "teknisi" };
const tek2 = { email: "tek2@b.com", role: "teknisi" };

async function newTiket(who = user) {
  const res = await call("/api/konsultasi", { ...who, method: "POST", body: { device: "laptop", answers: form } });
  return (await res.json()).id;
}

// Buka WebSocket, kirim auth, dan kumpulkan semua event.
async function openWs(tiketId, who, { auth = true } = {}) {
  const ws = new WebSocket(wsUrl(tiketId));
  const events = [];
  const waiters = [];
  ws.onmessage = (e) => {
    const ev = JSON.parse(e.data);
    events.push(ev);
    waiters.splice(0).forEach((w) => w());
  };
  const closed = new Promise((r) => { ws.onclose = (e) => r(e.code); });
  await new Promise((r) => { ws.onopen = r; });
  if (auth) ws.send(JSON.stringify({ type: "auth", token: await tokenFor(who.email, who.role) }));
  const next = async (type) => {
    for (;;) {
      const i = events.findIndex((e) => e.type === type);
      if (i >= 0) return events.splice(i, 1)[0];
      await new Promise((r) => { waiters.push(r); setTimeout(r, 2000); });
      if (ws.readyState > 1 && !events.length) throw new Error(`socket closed waiting for ${type}`);
    }
  };
  return { ws, next, closed };
}

test("tiket: antrean, ambil atomik, dan hak akses", async () => {
  const id = await newTiket();
  assert.equal((await call("/api/tiket", { email: null })).status, 401);

  const mine = await (await call("/api/tiket", user)).json();
  assert.ok(mine.items.some((t) => t.id === id));
  const other = await (await call("/api/tiket", { email: "lain@b.com" })).json();
  assert.equal(other.items.length, 0);
  const queue = await (await call("/api/tiket?status=open", tek)).json();
  assert.ok(queue.items.some((t) => t.id === id));

  assert.equal((await call(`/api/tiket/${id}/ambil`, { ...user, method: "POST" })).status, 403);
  assert.equal((await call("/api/tiket/abc/ambil", { ...tek, method: "POST" })).status, 400);
  assert.equal((await call("/api/tiket/9999/ambil", { ...tek, method: "POST" })).status, 404);

  const [a, b] = await Promise.all([
    call(`/api/tiket/${id}/ambil`, { ...tek, method: "POST" }),
    call(`/api/tiket/${id}/ambil`, { ...tek2, method: "POST" }),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  assert.equal((await call("/api/tiket?status=bogus", user)).status, 400);
});

test("chat REST: hanya peserta, hanya saat assigned, riwayat dan setelah-id", async () => {
  const id = await newTiket();
  const post = (who, teks) => call(`/api/tiket/${id}/pesan`, { ...who, method: "POST", body: { teks } });

  assert.equal((await post(user, "halo")).status, 409); // belum diambil
  await call(`/api/tiket/${id}/ambil`, { ...tek, method: "POST" });

  const first = await post(user, "  Laptop saya lambat  ");
  assert.equal(first.status, 201);
  assert.equal((await first.json()).teks, "Laptop saya lambat");
  const reply = await (await post(tek, "Coba buka Task Manager")).json();
  assert.equal(reply.role, "teknisi");

  assert.equal((await post({ email: "asing@b.com" }, "hai")).status, 404);
  assert.equal((await post(tek2, "hai")).status, 404);
  assert.equal((await post(user, "")).status, 400);
  assert.equal((await post(user, "x".repeat(2001))).status, 400);
  assert.equal((await post(user, 42)).status, 400);

  const all = await (await call(`/api/tiket/${id}/pesan`, user)).json();
  assert.equal(all.items.length, 2);
  const after = await (await call(`/api/tiket/${id}/pesan?after=${all.items[0].id}`, tek)).json();
  assert.equal(after.items.length, 1);
  assert.equal((await call(`/api/tiket/${id}/pesan`, { email: "asing@b.com" })).status, 404);
  assert.equal((await call(`/api/tiket/${id}/pesan`, { email: "adm@b.com", role: "admin" })).status, 200);
  assert.equal((await post({ email: "adm@b.com" }, "intip")).status, 404);

  assert.equal((await call(`/api/tiket/${id}/tutup`, { email: "asing@b.com", method: "POST" })).status, 404);
  assert.equal((await call(`/api/tiket/${id}/tutup`, { ...user, method: "POST" })).status, 200);
  assert.equal((await call(`/api/tiket/${id}/tutup`, { ...user, method: "POST" })).status, 409);
  assert.equal((await post(tek, "masih ada?")).status, 409);
});

test("WebSocket: auth lewat pesan pertama, siaran dua arah, dan status", async () => {
  const id = await newTiket();
  await call(`/api/tiket/${id}/ambil`, { ...tek, method: "POST" });

  const u = await openWs(id, user);
  const t = await openWs(id, tek);
  assert.equal((await u.next("ready")).status, "assigned");
  await t.next("ready");

  u.ws.send(JSON.stringify({ type: "message", teks: "Halo teknisi" }));
  const got = await t.next("message");
  assert.equal(got.teks, "Halo teknisi");
  assert.equal(got.role, "user");
  assert.equal((await u.next("message")).teks, "Halo teknisi"); // pengirim juga menerima

  // Pesan dari REST ikut disiarkan ke WebSocket
  await call(`/api/tiket/${id}/pesan`, { ...tek, method: "POST", body: { teks: "Lewat REST" } });
  assert.equal((await u.next("message")).teks, "Lewat REST");

  t.ws.send(JSON.stringify({ type: "message", teks: "" }));
  assert.ok((await t.next("error")).error);

  await call(`/api/tiket/${id}/tutup`, { ...tek, method: "POST" });
  assert.equal((await u.next("status")).status, "closed");

  // Riwayat tampil saat sambung ulang
  const again = await openWs(id, user);
  assert.equal((await again.next("ready")).messages.length, 2);
  for (const c of [u, t, again]) c.ws.close();
});

test("WebSocket: token palsu, bukan peserta, dan tanpa auth ditolak", async () => {
  const id = await newTiket();

  const bad = await openWs(id, user, { auth: false });
  bad.ws.send(JSON.stringify({ type: "auth", token: "f".repeat(64) }));
  assert.equal(await bad.closed, 4401);

  const stranger = await openWs(id, { email: "asing@b.com" });
  assert.equal(await stranger.closed, 4401);

  const noAuth = await openWs(id, user, { auth: false });
  noAuth.ws.send(JSON.stringify({ type: "message", teks: "tanpa login" }));
  assert.equal(await noAuth.closed, 4401);

  const junk = await openWs(id, user, { auth: false });
  junk.ws.send("bukan json");
  assert.equal(await junk.closed, 4400);
});
