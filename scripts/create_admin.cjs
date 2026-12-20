/**
 * Seed an admin account: node scripts/create_admin.cjs <email> <password> [name]
 * Idempotent: updates role to admin if the account already exists.
 * Requires APP_DATA_DIR (or defaults) to locate the SQLite DB.
 */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");

const [email, password, nameArg] = process.argv.slice(2);
if (!email || !password) {
  console.error("usage: node scripts/create_admin.cjs <email> <password> [name]");
  process.exit(1);
}

const dataDir = process.env.APP_DATA_DIR || path.join(process.cwd(), "data");
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = process.env.DB_PATH || path.join(dataDir, "lablens.db");
const db = new Database(dbPath);
db.pragma("journal_mode = WAL");

// Mirror lib/db.ts migrations so seeding works on an existing or fresh DB.
db.exec(`CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  locale TEXT NOT NULL DEFAULT 'en',
  theme TEXT NOT NULL DEFAULT 'light',
  explanation_mode TEXT NOT NULL DEFAULT 'simple',
  created_at TEXT NOT NULL
);`);
const cols = db.pragma("table_info(users)");
if (!cols.some((c) => c.name === "role")) {
  db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'");
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

const em = email.trim().toLowerCase();
const name = (nameArg || "Admin").trim();
const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(em);

if (existing) {
  db.prepare("UPDATE users SET role = 'admin', name = ? WHERE id = ?").run(name, existing.id);
  console.log(`Updated role to admin for ${em}`);
} else {
  db.prepare(
    "INSERT INTO users (id, email, name, password_hash, role, locale, theme, explanation_mode, created_at) VALUES (?, ?, ?, ?, 'admin', 'en', 'light', 'simple', ?)"
  ).run(
    crypto.randomBytes(16).toString("base64url").slice(0, 22),
    em,
    name,
    hashPassword(password),
    new Date().toISOString()
  );
  console.log(`Created admin account ${em} (${name})`);
}
db.close();
