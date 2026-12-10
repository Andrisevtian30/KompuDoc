const http = require("node:http");
const { HttpError, authenticate, requireRole } = require("./http");
const { SECURITY_HEADERS, corsHeaders, clientIp, limiter } = require("./security");
const config = require("./config");

// Setiap route: { method, path, auth?, roles?, raw?, handler(ctx) } -> [status, body, headers?]
// body Buffer dikirim apa adanya (harus menyertakan Content-Type di headers); selain itu di-JSON-kan.
// raw: { max } = baca body biner (ctx.raw) dengan batas max byte, bukan JSON.
const routes = [
  ...require("./routes/auth"),
  ...require("./routes/content"),
  ...require("./routes/konsultasi"),
  ...require("./routes/tiket"),
  ...require("./routes/lampiran"),
  ...require("./routes/servis"),
  ...require("./routes/sparepart"),
  ...require("./routes/troubleshooting"),
  ...require("./routes/riwayat"),
].map((r) => {
  const keys = [];
  const re = new RegExp("^" + r.path.replace(/:(\w+)/g, (_, k) => (keys.push(k), "([^/]+)")) + "/?$");
  return { ...r, re, keys };
});

const MAX_JSON = 20 * 1024;
const AUTH_PATHS = new Set(["/api/auth/login", "/api/auth/register"]);

function readBody(req, max) {
  return new Promise((resolve, reject) => {
    if (Number(req.headers["content-length"]) > max) return reject(new HttpError(413, "Request terlalu besar."));
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > max) { reject(new HttpError(413, "Request terlalu besar.")); req.destroy(); }
      else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function readJson(req) {
  const buf = await readBody(req, MAX_JSON);
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString()); }
  catch { throw new HttpError(400, "JSON tidak valid."); }
}

function send(req, res, status, body, extra = {}) {
  if (res.headersSent) return;
  const isBuffer = Buffer.isBuffer(body);
  const payload = status === 204 || body === undefined ? "" : isBuffer ? body : JSON.stringify(body);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    ...corsHeaders(req),
    ...(!isBuffer && { "Content-Type": "application/json; charset=utf-8" }),
    ...extra,
  });
  res.end(payload);
}

function rateLimit(req, url) {
  const ip = clientIp(req);
  let wait = limiter.hit(`ip:${ip}`, config.rateLimitPerMin, 60 * 1000);
  if (!wait && req.method === "POST" && AUTH_PATHS.has(url.pathname)) {
    wait = limiter.hit(`auth:${ip}`, config.authRateLimit, 15 * 60 * 1000);
  }
  if (wait) throw new HttpError(429, "Terlalu banyak permintaan. Coba lagi nanti.", { retryAfter: wait });
}

async function handle(req, res) {
  try {
    if (req.method === "OPTIONS") return send(req, res, 204);

    const url = new URL(req.url, "http://localhost");
    rateLimit(req, url);
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = r.re.exec(url.pathname);
      if (!m) continue;

      const params = {};
      r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
      // Autentikasi dan role diperiksa sebelum body dibaca.
      const user = r.auth || r.roles ? authenticate(req) : null;
      if (user) requireRole(user, r.roles);
      const hasBody = ["POST", "PUT", "PATCH"].includes(req.method);
      const ctx = {
        params,
        query: Object.fromEntries(url.searchParams),
        body: hasBody && !r.raw ? await readJson(req) : {},
        raw: hasBody && r.raw ? await readBody(req, r.raw.max) : null,
        contentType: String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase(),
        ip: clientIp(req),
        user,
        email: user ? user.email : null,
        token: user ? user.token : null,
      };
      const [status, body, headers] = await r.handler(ctx);
      return send(req, res, status, body, headers);
    }
    send(req, res, 404, { error: "Endpoint tidak ditemukan." });
  } catch (err) {
    if (err instanceof HttpError) {
      const { retryAfter, ...extra } = err.extra;
      return send(req, res, err.status, { error: err.message, ...extra }, retryAfter ? { "Retry-After": String(retryAfter) } : {});
    }
    if (err instanceof URIError) return send(req, res, 400, { error: "URL tidak valid." });
    console.error(err);
    send(req, res, 500, { error: "Terjadi kesalahan pada server." });
  }
}

const server = http.createServer(handle);
// Batasi koneksi lambat (slowloris) dan permintaan yang menggantung.
server.headersTimeout = 15000;
server.requestTimeout = 30000;
server.keepAliveTimeout = 5000;

module.exports = server;
