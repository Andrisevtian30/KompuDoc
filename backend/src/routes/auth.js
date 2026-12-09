const { promisify } = require("node:util");
const { randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const db = require("../db");
const { HttpError } = require("../http");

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

module.exports = [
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

      return [201, { email, username }];
    },
  },
  {
    method: "POST", path: "/api/auth/login",
    handler: async ({ body }) => {
      const { email, username, password } = loginCredentials(body);
      const user = email
        ? db.prepare("SELECT email, username, password_salt, password_hash FROM users WHERE email = ?").get(email)
        : db.prepare("SELECT email, username, password_salt, password_hash FROM users WHERE username = ? COLLATE NOCASE").get(username);
      const salt = user?.password_salt || "kompudoc-invalid-user-salt";
      const actualHash = await passwordHash(password, salt);
      const expectedHash = user ? Buffer.from(user.password_hash, "hex") : Buffer.alloc(HASH_LENGTH);
      const usernameMatches = user && (!email || user.username.toLowerCase() === username.toLowerCase());

      if (!timingSafeEqual(actualHash, expectedHash) || !usernameMatches) {
        throw new HttpError(401, "Email, username, atau password salah.");
      }

      return [200, { email: user.email, username: user.username }];
    },
  },
];
