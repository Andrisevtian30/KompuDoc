// Header keamanan, CORS, IP klien, dan pembatas laju (in-memory; cukup untuk satu instance server).
const config = require("./config");

// API hanya mengembalikan JSON/berkas, jadi CSP dibuat paling ketat.
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Cross-Origin-Resource-Policy": "same-site",
  "Cache-Control": "no-store",
  ...(config.isProd && { "Strict-Transport-Security": "max-age=31536000; includeSubDomains" }),
};

function corsHeaders(req) {
  const origin = req.headers.origin;
  const headers = {
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-User-Email",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin",
  };
  if (config.corsOrigins.includes("*")) headers["Access-Control-Allow-Origin"] = "*";
  else if (origin && config.originAllowed(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function clientIp(req) {
  if (config.trustProxy) {
    // Satu proxy tepercaya menambahkan IP klien di ujung kanan; entri kiri bisa dipalsukan klien.
    const forwarded = String(req.headers["x-forwarded-for"] || "").split(",").pop().trim();
    if (forwarded) return forwarded;
  }
  return req.socket.remoteAddress || "unknown";
}

const MAX_KEYS = 20000;

// Jendela tetap: maks `max` kejadian per `windowMs` per kunci.
class RateLimiter {
  constructor() {
    this.hits = new Map();
    this.timer = setInterval(() => this.sweep(), 60000);
    this.timer.unref();
  }
  sweep() {
    const now = Date.now();
    for (const [k, v] of this.hits) if (v.reset <= now) this.hits.delete(k);
  }
  // Mengembalikan 0 bila diizinkan, atau detik tunggu bila melewati batas.
  hit(key, max, windowMs) {
    const now = Date.now();
    let entry = this.hits.get(key);
    if (!entry || entry.reset <= now) {
      if (this.hits.size >= MAX_KEYS) this.sweep();
      if (this.hits.size >= MAX_KEYS) this.hits.clear(); // pertahanan memori terakhir
      entry = { count: 0, reset: now + windowMs };
      this.hits.set(key, entry);
    }
    entry.count++;
    return entry.count > max ? Math.ceil((entry.reset - now) / 1000) : 0;
  }
  peek(key, max) {
    const entry = this.hits.get(key);
    return entry && entry.reset > Date.now() && entry.count >= max ? Math.ceil((entry.reset - Date.now()) / 1000) : 0;
  }
  add(key, windowMs) { this.hit(key, Infinity, windowMs); }
  clear(key) { this.hits.delete(key); }
}

const limiter = new RateLimiter();

module.exports = { SECURITY_HEADERS, corsHeaders, clientIp, limiter };
