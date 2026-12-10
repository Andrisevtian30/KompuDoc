const test = require("node:test");
const assert = require("node:assert/strict");
const { setup, call, db } = require("./helpers");

setup();

const admin = { email: "admin@b.com", role: "admin" };
const user = { email: "pembeli@b.com" };
const tek = { email: "tek@b.com", role: "teknisi" };
const form = {
  merek_model: "Asus VivoBook", os: "Windows 11", gejala: "Lambat / hang",
  masalah: "Sangat lambat saat membuka aplikasi", sejak_kapan: "Beberapa hari",
};

async function addPart(nama, harga, stok) {
  const res = await call("/api/sparepart", { ...admin, method: "POST", body: { nama, harga, stok } });
  assert.equal(res.status, 201);
  return res.json();
}
const order = (who, items) => call("/api/pesanan", { ...who, method: "POST", body: { items } });
const stokOf = (id) => db.prepare("SELECT stok FROM spare_parts WHERE id = ?").get(id).stok;

test("katalog spare part: baca publik, tulis hanya admin, validasi", async () => {
  const part = await addPart("RAM DDR4 8GB", 450000, 10);
  assert.equal((await call("/api/sparepart", { email: null })).status, 200);
  assert.equal((await call(`/api/sparepart/${part.id}`, { email: null })).status, 200);
  const body = { nama: "SSD 256GB", harga: 400000, stok: 3 };
  assert.equal((await call("/api/sparepart", { ...user, method: "POST", body })).status, 403);
  assert.equal((await call("/api/sparepart", { ...tek, method: "POST", body })).status, 403);
  assert.equal((await call("/api/sparepart", { ...admin, method: "POST", body: { ...body, harga: -1 } })).status, 400);
  assert.equal((await call("/api/sparepart", { ...admin, method: "POST", body: { ...body, stok: 1.5 } })).status, 400);
  assert.equal((await call("/api/sparepart", { ...admin, method: "POST", body: { ...body, harga: "1000" } })).status, 400);
  assert.equal((await call("/api/sparepart", { ...admin, method: "POST", body: { ...body, nama: "ram ddr4 8gb" } })).status, 409);
  const put = await call(`/api/sparepart/${part.id}`, { ...admin, method: "PUT", body: { nama: "RAM DDR4 8GB", harga: 500000, stok: 10 } });
  assert.equal((await put.json()).harga, 500000);
  const search = await (await call("/api/sparepart?q=ram", { email: null })).json();
  assert.equal(search.items.length, 1);
});

test("pesanan: total, snapshot harga, stok berkurang, dan validasi", async () => {
  const a = await addPart("Charger 65W", 150000, 5);
  const b = await addPart("Baterai laptop", 300000, 2);
  assert.equal((await order({ email: null }, [{ sparepartId: a.id, jumlah: 1 }])).status, 401);
  for (const items of [[], "x", [{ sparepartId: a.id, jumlah: 0 }], [{ sparepartId: a.id, jumlah: 1.5 }], [{ sparepartId: "abc", jumlah: 1 }], [null]]) {
    assert.equal((await order(user, items)).status, 400, JSON.stringify(items));
  }
  assert.equal((await order(user, [{ sparepartId: 99999, jumlah: 1 }])).status, 404);

  // item ganda digabung
  const ok = await order(user, [{ sparepartId: a.id, jumlah: 2 }, { sparepartId: b.id, jumlah: 1 }, { sparepartId: a.id, jumlah: 1 }]);
  assert.equal(ok.status, 201);
  const pesanan = await ok.json();
  assert.equal(pesanan.total, 150000 * 3 + 300000);
  assert.equal(pesanan.items.length, 2);
  assert.equal(stokOf(a.id), 2);
  assert.equal(stokOf(b.id), 1);

  // harga berubah: pesanan lama tetap memakai snapshot
  await call(`/api/sparepart/${a.id}`, { ...admin, method: "PUT", body: { nama: "Charger 65W", harga: 999, stok: 2 } });
  const mine = await (await call("/api/pesanan", user)).json();
  assert.equal(mine.items[0].total, 750000);
  assert.equal((await (await call("/api/pesanan", { email: "lain@b.com" })).json()).items.length, 0);
  assert.equal((await (await call("/api/pesanan", admin)).json()).items.length >= 1, true);
});

test("pesanan: stok kurang membatalkan seluruh pesanan (tanpa pengurangan sebagian)", async () => {
  const a = await addPart("Fan CPU", 80000, 5);
  const b = await addPart("Thermal paste", 30000, 1);
  const res = await order(user, [{ sparepartId: a.id, jumlah: 3 }, { sparepartId: b.id, jumlah: 2 }]);
  assert.equal(res.status, 409);
  assert.equal(stokOf(a.id), 5);
  assert.equal(stokOf(b.id), 1);
});

test("pesanan: pesanan serentak tidak membuat stok negatif atau terjual berlebih", async () => {
  const part = await addPart("Keyboard laptop", 200000, 5);
  const results = await Promise.all(
    Array.from({ length: 12 }, (_, i) => order({ email: `ramai${i}@b.com` }, [{ sparepartId: part.id, jumlah: 1 }]))
  );
  const statuses = results.map((r) => r.status);
  assert.equal(statuses.filter((s) => s === 201).length, 5);
  assert.equal(statuses.filter((s) => s === 409).length, 7);
  assert.equal(stokOf(part.id), 0);
  const sold = db.prepare("SELECT SUM(jumlah) AS n FROM pesanan_part_item WHERE sparepart_id = ?").get(part.id).n;
  assert.equal(sold, 5);
});

test("hapus spare part tidak merusak riwayat pesanan", async () => {
  const part = await addPart("Kabel SATA", 20000, 4);
  const pesanan = await (await order(user, [{ sparepartId: part.id, jumlah: 1 }])).json();
  assert.equal((await call(`/api/sparepart/${part.id}`, { ...admin, method: "DELETE" })).status, 204);
  const list = await (await call("/api/pesanan", user)).json();
  const found = list.items.find((p) => p.id === pesanan.id);
  assert.equal(found.items[0].nama, "Kabel SATA");
  assert.equal(found.items[0].sparepartId, null);
});

test("servis: eskalasi dari tiket, status, dan hak akses", async () => {
  const tiketId = (await (await call("/api/konsultasi", { ...user, method: "POST", body: { device: "laptop", answers: form } })).json()).id;
  const body = { tiketId, alamat: "Jl. Mawar No. 5, Surabaya", catatan: "Layar mati total" };

  assert.equal((await call("/api/servis", { email: null, method: "POST", body })).status, 401);
  assert.equal((await call("/api/servis", { email: "asing@b.com", method: "POST", body })).status, 404); // tiket orang lain
  assert.equal((await call("/api/servis", { ...user, method: "POST", body: { ...body, alamat: "pendek" } })).status, 400);
  assert.equal((await call("/api/servis", { ...user, method: "POST", body: { ...body, tiketId: "x" } })).status, 400);

  const created = await call("/api/servis", { ...user, method: "POST", body });
  assert.equal(created.status, 201);
  const servis = await created.json();
  assert.equal(servis.status, "diajukan");
  assert.equal(servis.device, "laptop");
  assert.equal((await call("/api/servis", { ...user, method: "POST", body })).status, 409); // sudah aktif

  assert.equal((await (await call("/api/servis", user)).json()).items.length, 1);
  assert.equal((await (await call("/api/servis", { email: "asing@b.com" })).json()).items.length, 0);
  assert.ok((await (await call("/api/servis", tek)).json()).items.some((s) => s.id === servis.id));

  const patch = (who, status) => call(`/api/servis/${servis.id}/status`, { ...who, method: "PATCH", body: { status } });
  assert.equal((await patch({ email: "asing@b.com" }, "dibatalkan")).status, 404);
  assert.equal((await patch(user, "dijadwalkan")).status, 403); // pemilik hanya boleh membatalkan
  assert.equal((await patch(tek, "ngawur")).status, 400);
  assert.equal((await patch(tek, "selesai")).status, 409); // lompat status
  for (const s of ["dijadwalkan", "dikerjakan", "selesai"]) assert.equal((await patch(tek, s)).status, 200, s);
  assert.equal((await patch(tek, "dikerjakan")).status, 409); // final

  // setelah selesai, tiket bisa diajukan servis lagi; pemilik boleh membatalkan saat diajukan
  const second = await (await call("/api/servis", { ...user, method: "POST", body })).json();
  const cancel = await call(`/api/servis/${second.id}/status`, { ...user, method: "PATCH", body: { status: "dibatalkan" } });
  assert.equal((await cancel.json()).status, "dibatalkan");
});
