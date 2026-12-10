const { promisify } = require("node:util");
const { randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const db = require("../db");
const config = require("../config");
const { HttpError, createSession, revokeToken } = require("../http");
const { limiter } = require("../security");

const scryptAsync = promisify(scrypt);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HASH_LENGTH = 64;

function credentials(input) {
  const body = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const fields = {};

  if (!EMAIL_RE.test(email) || email.length > 254) fields.email = "Masukkan alamat email yang valid.";
  if (username.length < 3 || username.length > 32 || /[\u0000-\u001f\u007f]/.test(username)) {
    fields.username = "Username harus berisi 3-32 karakter.";
  }
  if (password.length < 6 || password.length > 128) {
    fields.password = "Password harus berisi 6-128 karakter.";
  }
  if (Object.keys(fields).length) throw new HttpError(400, "Data akun belum valid.", { fields });

  return { email, username, password };
}

function loginCredentials(input) {
  const body = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const fields = {};

  if (email && (!EMAIL_RE.test(email) || email.length > 254)) {
    fields.email = "Masukkan alamat email yang valid.";
  }
  if (username.length < 3 || username.length > 32 || /[\u0000-\u001f\u007f]/.test(username)) {
    fields.username = "Username harus berisi 3-32 karakter.";
  }
  if (password.length < 6 || password.length > 128) {
    fields.password = "Password harus berisi 6-128 karakter.";
  }
  if (Object.keys(fields).length) throw new HttpError(400, "Data akun belum valid.", { fields });

  return { email, username, password };
}

async function passwordHash(password, salt) {
  return scryptAsync(password, salt, HASH_LENGTH);
}

const ROLES = ["user", "teknisi", "admin"];

// Admin pertama dibuat dari ADMIN_EMAIL / ADMIN_PASSWORD bila belum ada akun dengan email tsb.
async function bootstrapAdmin() {
  const { adminEmail: email, adminPassword: password } = config;
  if (!email || !password) return;
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) return;
  const salt = randomBytes(16).toString("hex");
  const hash = await passwordHash(password, salt);
  db.prepare("INSERT INTO users (email, username, password_salt, password_hash, role) VALUES (?, 'admin', ?, ?, 'admin')")
    .run(email, salt, hash.toString("hex"));
  console.log(`Akun admin dibuat untuk ${email}`);
}

function session(user) {
  return { email: user.email, username: user.username, role: user.role, ...createSession(user.email) };
}

const authRoutes = [
  {
    method: "POST", path: "/api/auth/register",
    handler: async ({ body }) => {
      const { email, username, password } = credentials(body);
      const salt = randomBytes(16).toString("hex");
      const hash = await passwordHash(password, salt);
      const existing = db.prepare("SELECT email FROM users WHERE email = ? OR username = ?").get(email, username);
      if (existing) throw new HttpError(409, "Email atau username sudah terdaftar.");

      db.prepare("INSERT INTO users (email, username, password_salt, password_hash) VALUES (?, ?, ?, ?)")
        .run(email, username, salt, hash.toString("hex"));

      return [201, session({ email, username, role: "user" })];
    },
  },
  {
    method: "POST", path: "/api/auth/login",
    handler: async ({ body, ip }) => {
      const { email, username, password } = loginCredentials(body);
      // Kunci sementara setelah beberapa kali gagal untuk akun yang sama dari IP yang sama.
      const failKey = `fail:${(email || username).toLowerCase()}|${ip}`;
      const wait = limiter.peek(failKey, config.loginMaxFails);
      if (wait) throw new HttpError(429, "Terlalu banyak percobaan masuk. Coba lagi nanti.", { retryAfter: wait });
      const user = email
        ? db.prepare("SELECT email, username, role, password_salt, password_hash FROM users WHERE email = ?").get(email)
        : db.prepare("SELECT email, username, role, password_salt, password_hash FROM users WHERE username = ? COLLATE NOCASE").get(username);
      const salt = user?.password_salt || "kompudoc-invalid-user-salt";
      const actualHash = await passwordHash(password, salt);
      const expectedHash = user ? Buffer.from(user.password_hash, "hex") : Buffer.alloc(HASH_LENGTH);
      const usernameMatches = user && (!email || user.username.toLowerCase() === username.toLowerCase());

      if (!timingSafeEqual(actualHash, expectedHash) || !usernameMatches) {
        limiter.add(failKey, 15 * 60 * 1000);
        throw new HttpError(401, "Email, username, atau password salah.");
      }
      limiter.clear(failKey);

      db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(new Date().toISOString());
      return [200, session(user)];
    },
  },
  {
    method: "POST", path: "/api/auth/logout", auth: true,
    handler: ({ token }) => {
      revokeToken(token);
      return [204];
    },
  },
  {
    method: "GET", path: "/api/auth/me", auth: true,
    handler: ({ user }) => [200, { email: user.email, username: user.username, role: user.role }],
  },
  // Admin mengubah role akun (mis. menjadikan seseorang teknisi).
  {
    method: "PATCH", path: "/api/users/:email/role", roles: ["admin"],
    handler: ({ params, body, user }) => {
      const email = params.email.trim().toLowerCase();
      if (typeof body.role !== "string" || !ROLES.includes(body.role)) {
        throw new HttpError(400, "Role harus user, teknisi, atau admin.", { fields: { role: "Role tidak valid." } });
      }
      if (email === user.email) throw new HttpError(400, "Anda tidak dapat mengubah role akun sendiri.");
      const target = db.prepare("SELECT email, username FROM users WHERE email = ?").get(email);
      if (!target) throw new HttpError(404, "Akun tidak ditemukan.");
      db.prepare("UPDATE users SET role = ? WHERE email = ?").run(body.role, email);
      return [200, { email, username: target.username, role: body.role }];
    },
  },
];

module.exports = authRoutes;
module.exports.bootstrapAdmin = bootstrapAdmin;
