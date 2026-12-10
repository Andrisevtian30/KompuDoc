const config = require("./config");
const { HttpError } = require("./http");

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

// Teks wajib dengan batas panjang; melempar error per-field bila tidak valid.
function text(value, field, label, { min = 1, max = 200, optional = false } = {}) {
  const v = typeof value === "string" ? value.trim() : "";
  if (!v && optional) return "";
  if (v.length < min || v.length > max || CONTROL_CHARS.test(v)) {
    throw new HttpError(400, "Data belum valid.", { fields: { [field]: `${label} harus berisi ${min}-${max} karakter.` } });
  }
  return v;
}

// Tautan video: wajib https, tanpa kredensial, dan host harus ada di VIDEO_HOSTS.
function videoUrl(value) {
  const fail = (msg) => new HttpError(400, "Data belum valid.", { fields: { url: msg } });
  if (typeof value !== "string" || value.length > 500) throw fail("Tautan video tidak valid.");
  let u;
  try { u = new URL(value.trim()); } catch { throw fail("Tautan video tidak valid."); }
  if (u.protocol !== "https:" || u.username || u.password) throw fail("Tautan harus memakai https:// tanpa kredensial.");
  if (!config.videoHosts.includes(u.hostname.toLowerCase())) {
    throw fail(`Host video harus salah satu dari: ${config.videoHosts.join(", ")}.`);
  }
  return u.toString();
}

function slugify(name) {
  return name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "kategori";
}

function id(value, label = "ID") {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new HttpError(400, `${label} tidak valid.`);
  return n;
}

module.exports = { text, videoUrl, slugify, id };
