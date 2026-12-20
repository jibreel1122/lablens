import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { config, ensureDirs } from "./config";
import { nowIso, randomId } from "./crypto";
import type {
  AssistantMessage,
  ChatMessage,
  LabTestResult,
  Report,
  ReportFile,
  User,
} from "./types";

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (_db) return _db;
  ensureDirs();
  if (config.dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  }
  const db = new Database(config.dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  migrate(db);
  _db = db;
  return db;
}

export function closeDb(): void {
  if (_db) {
    _db.close();
    _db = null;
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  locale TEXT NOT NULL DEFAULT 'en',
  theme TEXT NOT NULL DEFAULT 'light',
  explanation_mode TEXT NOT NULL DEFAULT 'simple',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  guest_id TEXT,
  title TEXT NOT NULL,
  note TEXT,
  lab_name TEXT,
  collected_at TEXT,
  reported_at TEXT,
  pages INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'queued',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reports_user ON reports(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS report_files (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  stored_path TEXT NOT NULL,
  kind TEXT NOT NULL,
  page INTEGER NOT NULL DEFAULT 1,
  width INTEGER NOT NULL DEFAULT 0,
  height INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_files_report ON report_files(report_id);

CREATE TABLE IF NOT EXISTS tests (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  raw_name TEXT NOT NULL,
  normalized_name TEXT,
  category TEXT,
  result_raw TEXT NOT NULL,
  numeric_value REAL,
  textual_value TEXT,
  unit TEXT,
  unit_canonical TEXT,
  range_raw TEXT,
  range_low REAL,
  range_high REAL,
  comparator TEXT,
  report_flag TEXT,
  computed_status TEXT NOT NULL DEFAULT 'unknown',
  extraction_confidence REAL NOT NULL DEFAULT 0,
  needs_review INTEGER NOT NULL DEFAULT 0,
  source_page INTEGER NOT NULL DEFAULT 1,
  edited INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tests_report ON tests(report_id);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chat_report ON chat_messages(report_id, created_at);

CREATE TABLE IF NOT EXISTS assistant_messages (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  guest_id TEXT,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_assistant_owner ON assistant_messages(user_id, guest_id, created_at);

CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  action TEXT NOT NULL,
  ip TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_events(user_id, created_at);
`;

function migrate(db: Database.Database): void {
  db.exec(SCHEMA);
  migrateUserRole(db);
  migrateReportsGuest(db);
  db.exec("CREATE INDEX IF NOT EXISTS idx_reports_guest ON reports(guest_id, created_at DESC)");
}

/** Add the role column to users if missing (existing databases). */
function migrateUserRole(db: Database.Database): void {
  const cols = db.pragma("table_info(users)") as Array<{ name: string }>;
  if (!cols.some((c) => c.name === "role")) {
    db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'");
  }
}

/**
 * Upgrade reports for guest uploads: make user_id nullable and add guest_id.
 * SQLite cannot ALTER these, so rebuild the table (data is preserved).
 */
function migrateReportsGuest(db: Database.Database): void {
  const cols = db.pragma("table_info(reports)") as Array<{ name: string; notnull: number }>;
  const userNullable = cols.find((c) => c.name === "user_id")?.notnull === 0;
  const hasGuest = cols.some((c) => c.name === "guest_id");
  if (userNullable && hasGuest) return;

  db.pragma("foreign_keys = OFF");
  db.exec("BEGIN");
  try {
    db.exec(`
      CREATE TABLE reports_v2 (
        id TEXT PRIMARY KEY,
        user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
        guest_id TEXT,
        title TEXT NOT NULL,
        note TEXT,
        lab_name TEXT,
        collected_at TEXT,
        reported_at TEXT,
        pages INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'queued',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO reports_v2 (id, user_id, guest_id, title, note, lab_name, collected_at, reported_at, pages, status, created_at, updated_at)
        SELECT id, user_id, NULL, title, note, lab_name, collected_at, reported_at, pages, status, created_at, updated_at FROM reports;
      DROP TABLE reports;
      ALTER TABLE reports_v2 RENAME TO reports;
      CREATE INDEX IF NOT EXISTS idx_reports_user ON reports(user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_reports_guest ON reports(guest_id, created_at DESC);
    `);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  } finally {
    db.pragma("foreign_keys = ON");
  }
}

// ---------- users ----------

export type UserRow = User;

function rowToUser(row: Record<string, unknown>): UserRow {
  return {
    id: row.id as string,
    email: row.email as string,
    name: row.name as string,
    passwordHash: row.password_hash as string,
    role: (row.role as User["role"]) ?? "user",
    locale: (row.locale as User["locale"]) ?? "en",
    theme: (row.theme as User["theme"]) ?? "light",
    explanationMode: (row.explanation_mode as User["explanationMode"]) ?? "simple",
    createdAt: row.created_at as string,
  };
}

export function findUserByEmail(email: string): UserRow | undefined {
  const row = getDb()
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(email.toLowerCase()) as Record<string, unknown> | undefined;
  return row ? rowToUser(row) : undefined;
}

export function findUserById(id: string): UserRow | undefined {
  const row = getDb().prepare("SELECT * FROM users WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? rowToUser(row) : undefined;
}

export function createUser(input: {
  email: string;
  name: string;
  passwordHash: string;
}): UserRow {
  const id = randomId();
  const now = nowIso();
  getDb()
    .prepare(
      `INSERT INTO users (id, email, name, password_hash, role, locale, theme, explanation_mode, created_at)
       VALUES (?, ?, ?, ?, 'user', 'en', 'light', 'simple', ?)`
    )
    .run(id, input.email.toLowerCase(), input.name, input.passwordHash, now);
  const u = findUserById(id);
  if (!u) throw new Error("user creation failed");
  return u;
}

export function setUserRole(id: string, role: "user" | "admin"): void {
  getDb().prepare("UPDATE users SET role = ? WHERE id = ?").run(role, id);
}

export function updateUser(
  id: string,
  patch: Partial<Pick<User, "name" | "locale" | "theme" | "explanationMode">>
): void {
  const allowed: Array<keyof Pick<User, "name" | "locale" | "theme" | "explanationMode">> = [
    "name",
    "locale",
    "theme",
    "explanationMode",
  ];
  const cols: string[] = [];
  const vals: unknown[] = [];
  for (const k of allowed) {
    const v = patch[k];
    if (v === undefined) continue;
    const col = {
      name: "name",
      locale: "locale",
      theme: "theme",
      explanationMode: "explanation_mode",
    }[k];
    cols.push(`${col} = ?`);
    vals.push(v);
  }
  if (!cols.length) return;
  vals.push(id);
  getDb().prepare(`UPDATE users SET ${cols.join(", ")} WHERE id = ?`).run(...vals);
}

export function deleteUser(id: string): void {
  getDb().prepare("DELETE FROM users WHERE id = ?").run(id);
}

// ---------- reports ----------

export function createReport(
  owner: { userId: string | null; guestId: string | null },
  input: Partial<Pick<Report, "title" | "note" | "labName" | "collectedAt" | "reportedAt">> = {}
): Report {
  const id = randomId();
  const now = nowIso();
  getDb()
    .prepare(
      `INSERT INTO reports (id, user_id, guest_id, title, note, lab_name, collected_at, reported_at, pages, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'queued', ?, ?)`
    )
    .run(
      id,
      owner.userId,
      owner.guestId,
      input.title || defaultReportTitle(),
      input.note || null,
      input.labName || null,
      input.collectedAt || null,
      input.reportedAt || null,
      now,
      now
    );
  return getReportById(id)!;
}

export function defaultReportTitle(): string {
  const d = new Date();
  return `Lab Report — ${d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })}`;
}

function rowToReport(row: Record<string, unknown>): Report {
  return {
    id: row.id as string,
    userId: (row.user_id as string | null) ?? (row.userId as string | null) ?? null,
    guestId: (row.guest_id as string | null) ?? (row.guestId as string | null) ?? null,
    title: row.title as string,
    note: (row.note as string | null) ?? null,
    labName: (row.lab_name as string | null) ?? (row.labName as string | null) ?? null,
    collectedAt: (row.collected_at as string | null) ?? (row.collectedAt as string | null) ?? null,
    reportedAt: (row.reported_at as string | null) ?? (row.reportedAt as string | null) ?? null,
    pages: row.pages as number,
    status: row.status as Report["status"],
    createdAt: (row.created_at as string) ?? (row.createdAt as string),
    updatedAt: (row.updated_at as string) ?? (row.updatedAt as string),
  };
}

export function getReportById(id: string): Report | undefined {
  const row = getDb().prepare("SELECT * FROM reports WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return row ? rowToReport(row) : undefined;
}

export function getReportForUser(reportId: string, userId: string): Report | undefined {
  const row = getDb()
    .prepare("SELECT * FROM reports WHERE id = ? AND user_id = ?")
    .get(reportId, userId) as Record<string, unknown> | undefined;
  return row ? rowToReport(row) : undefined;
}

/** Ownership check that also allows guests (guest_id) and admins (any report). */
export function getReportAccess(
  reportId: string,
  opts: { userId: string | null; guestId: string | null; isAdmin: boolean }
): Report | undefined {
  if (opts.isAdmin) return getReportById(reportId);
  if (opts.userId) {
    const r = getReportForUser(reportId, opts.userId);
    if (r) return r;
  }
  if (opts.guestId) {
    const row = getDb()
      .prepare("SELECT * FROM reports WHERE id = ? AND guest_id = ?")
      .get(reportId, opts.guestId) as Record<string, unknown> | undefined;
    return row ? rowToReport(row) : undefined;
  }
  return undefined;
}

/** Reports owned by a user or a guest session. */
export function listReportsForOwner(
  owner: { userId: string | null; guestId: string | null },
  opts: { q?: string; sort?: "newest" | "oldest" } = {}
): Report[] {
  const where: string[] = [];
  const args: unknown[] = [];
  if (owner.userId) {
    where.push("user_id = ?");
    args.push(owner.userId);
  }
  if (owner.guestId) {
    where.push("guest_id = ?");
    args.push(owner.guestId);
  }
  if (!where.length) return [];
  const ownerClause = where.length > 1 ? `(${where.join(" OR ")})` : where[0];
  const filters: string[] = [ownerClause];
  if (opts.q) {
    filters.push("(title LIKE ? OR lab_name LIKE ? OR substr(collected_at,1,10) LIKE ?)");
    const like = `%${opts.q}%`;
    args.push(like, like, like);
  }
  const order = opts.sort === "oldest" ? "ASC" : "DESC";
  const rows = getDb()
    .prepare(`SELECT * FROM reports WHERE ${filters.join(" AND ")} ORDER BY created_at ${order}`)
    .all(...args) as Array<Record<string, unknown>>;
  return rows.map(rowToReport);
}

export function listReportsForUser(
  userId: string,
  opts: { q?: string; sort?: "newest" | "oldest" } = {}
): Report[] {
  const where = ["user_id = ?"];
  const args: unknown[] = [userId];
  if (opts.q) {
    where.push("(title LIKE ? OR lab_name LIKE ? OR substr(collected_at,1,10) LIKE ?)");
    const like = `%${opts.q}%`;
    args.push(like, like, like);
  }
  const order = opts.sort === "oldest" ? "ASC" : "DESC";
  const rows = getDb()
    .prepare(`SELECT * FROM reports WHERE ${where.join(" AND ")} ORDER BY created_at ${order}`)
    .all(...args) as Array<Record<string, unknown>>;
  return rows.map(rowToReport);
}

export function updateReport(
  reportId: string,
  patch: Partial<Pick<Report, "title" | "note" | "labName" | "collectedAt" | "reportedAt" | "pages" | "status">>
): void {
  const colMap: Record<string, string> = {
    title: "title",
    note: "note",
    labName: "lab_name",
    collectedAt: "collected_at",
    reportedAt: "reported_at",
    pages: "pages",
    status: "status",
  };
  const cols: string[] = [];
  const vals: unknown[] = [];
  for (const [k, col] of Object.entries(colMap)) {
    const v = (patch as Record<string, unknown>)[k];
    if (v === undefined) continue;
    cols.push(`${col} = ?`);
    vals.push(v);
  }
  if (!cols.length) return;
  vals.push(nowIso(), reportId);
  getDb()
    .prepare(`UPDATE reports SET ${cols.join(", ")}, updated_at = ? WHERE id = ?`)
    .run(...vals);
}

export function deleteReport(reportId: string): void {
  const files = getDb()
    .prepare("SELECT stored_path FROM report_files WHERE report_id = ?")
    .all(reportId) as Array<{ stored_path: string }>;
  for (const f of files) {
    try {
      const p = path.isAbsolute(f.stored_path) ? f.stored_path : path.join(config.root, f.stored_path);
      if (p && fs.existsSync(p)) fs.unlinkSync(p);
    } catch {
      /* best effort */
    }
  }
  getDb().prepare("DELETE FROM reports WHERE id = ?").run(reportId);
}

// ---------- files ----------

export function addReportFile(input: {
  reportId: string;
  filename: string;
  storedPath: string;
  kind: "image" | "pdf";
  page: number;
  width: number;
  height: number;
  sha256: string;
}): void {
  getDb()
    .prepare(
      `INSERT INTO report_files (id, report_id, filename, stored_path, kind, page, width, height, sha256, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      randomId(),
      input.reportId,
      input.filename,
      input.storedPath,
      input.kind,
      input.page,
      input.width,
      input.height,
      input.sha256,
      nowIso()
    );
}

export function listReportFiles(reportId: string): ReportFile[] {
  const rows = getDb()
    .prepare("SELECT * FROM report_files WHERE report_id = ? ORDER BY page, created_at")
    .all(reportId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    reportId: r.report_id as string,
    filename: r.filename as string,
    storedPath: r.stored_path as string,
    kind: r.kind as "image" | "pdf",
    page: r.page as number,
    width: r.width as number,
    height: r.height as number,
    sha256: r.sha256 as string,
    createdAt: r.created_at as string,
  }));
}

// ---------- tests ----------

export function insertTest(
  reportId: string,
  t: Omit<LabTestResult, "id" | "reportId" | "createdAt">
): void {
  getDb()
    .prepare(
      `INSERT INTO tests (id, report_id, raw_name, normalized_name, category, result_raw, numeric_value,
        textual_value, unit, unit_canonical, range_raw, range_low, range_high, comparator, report_flag,
        computed_status, extraction_confidence, needs_review, source_page, edited, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      randomId(),
      reportId,
      t.rawName,
      t.normalizedName ?? null,
      t.category ?? null,
      t.resultRaw,
      t.numericValue ?? null,
      t.textualValue ?? null,
      t.unit ?? null,
      t.unitCanonical ?? null,
      t.rangeRaw ?? null,
      t.rangeLow ?? null,
      t.rangeHigh ?? null,
      t.comparator ?? null,
      t.reportFlag ?? null,
      t.computedStatus,
      t.extractionConfidence,
      t.needsReview ? 1 : 0,
      t.sourcePage,
      t.edited ? 1 : 0,
      nowIso()
    );
}

export function listTests(reportId: string): LabTestResult[] {
  const rows = getDb()
    .prepare("SELECT * FROM tests WHERE report_id = ? ORDER BY created_at")
    .all(reportId) as Array<Record<string, unknown>>;
  return rows.map(rowToTest);
}

export function updateTest(
  testId: string,
  patch: Partial<
    Pick<
      LabTestResult,
      | "rawName"
      | "resultRaw"
      | "numericValue"
      | "textualValue"
      | "unit"
      | "rangeRaw"
      | "rangeLow"
      | "rangeHigh"
      | "comparator"
      | "reportFlag"
      | "computedStatus"
      | "needsReview"
      | "edited"
    >
  >
): void {
  const colMap: Record<string, string> = {
    rawName: "raw_name",
    resultRaw: "result_raw",
    numericValue: "numeric_value",
    textualValue: "textual_value",
    unit: "unit",
    rangeRaw: "range_raw",
    rangeLow: "range_low",
    rangeHigh: "range_high",
    comparator: "comparator",
    reportFlag: "report_flag",
    computedStatus: "computed_status",
    needsReview: "needs_review",
    edited: "edited",
  };
  const cols: string[] = [];
  const vals: unknown[] = [];
  for (const [k, col] of Object.entries(colMap)) {
    let v = (patch as Record<string, unknown>)[k];
    if (v === undefined) continue;
    if (k === "needsReview") v = v ? 1 : 0;
    if (k === "edited") v = v ? 1 : 0;
    cols.push(`${col} = ?`);
    vals.push(v);
  }
  if (!cols.length) return;
  vals.push(testId);
  getDb().prepare(`UPDATE tests SET ${cols.join(", ")} WHERE id = ?`).run(...vals);
}

export function deleteTest(testId: string): void {
  getDb().prepare("DELETE FROM tests WHERE id = ?").run(testId);
}

export function deleteTestsForReport(reportId: string): void {
  getDb().prepare("DELETE FROM tests WHERE report_id = ?").run(reportId);
}

function rowToTest(r: Record<string, unknown>): LabTestResult {
  return {
    id: r.id as string,
    reportId: r.report_id as string,
    rawName: r.raw_name as string,
    normalizedName: (r.normalized_name as string) ?? null,
    category: (r.category as string) ?? null,
    resultRaw: r.result_raw as string,
    numericValue: (r.numeric_value as number | null) ?? null,
    textualValue: (r.textual_value as string | null) ?? null,
    unit: (r.unit as string | null) ?? null,
    unitCanonical: (r.unit_canonical as string | null) ?? null,
    rangeRaw: (r.range_raw as string | null) ?? null,
    rangeLow: (r.range_low as number | null) ?? null,
    rangeHigh: (r.range_high as number | null) ?? null,
    comparator: (r.comparator as LabTestResult["comparator"]) ?? null,
    reportFlag: (r.report_flag as string | null) ?? null,
    computedStatus: r.computed_status as LabTestResult["computedStatus"],
    extractionConfidence: r.extraction_confidence as number,
    needsReview: Boolean(r.needs_review),
    sourcePage: r.source_page as number,
    edited: Boolean(r.edited),
    createdAt: r.created_at as string,
  };
}

// ---------- chat ----------

export function addChatMessage(reportId: string, role: "user" | "assistant", content: string): void {
  getDb()
    .prepare(
      "INSERT INTO chat_messages (id, report_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)"
    )
    .run(randomId(), reportId, role, content, nowIso());
}

export function listChatMessages(reportId: string): ChatMessage[] {
  const rows = getDb()
    .prepare("SELECT * FROM chat_messages WHERE report_id = ? ORDER BY created_at ASC, rowid ASC")
    .all(reportId) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    id: row.id as string,
    reportId: row.report_id as string,
    role: row.role as ChatMessage["role"],
    content: row.content as string,
    createdAt: row.created_at as string,
  }));
}

// ---------- global assistant memory ----------

export function addAssistantMessage(
  owner: { userId: string | null; guestId: string | null },
  role: AssistantMessage["role"],
  content: string
): void {
  if (!owner.userId && !owner.guestId) return;
  getDb()
    .prepare(
      "INSERT INTO assistant_messages (id, user_id, guest_id, role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .run(randomId(), owner.userId, owner.guestId, role, content, nowIso());
}

export function listAssistantMessages(
  owner: { userId: string | null; guestId: string | null },
  limit = 20
): AssistantMessage[] {
  const owners: string[] = [];
  const args: unknown[] = [];
  if (owner.userId) {
    owners.push("user_id = ?");
    args.push(owner.userId);
  }
  if (owner.guestId) {
    owners.push("guest_id = ?");
    args.push(owner.guestId);
  }
  if (!owners.length) return [];
  const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
  const rows = getDb()
    .prepare(`SELECT * FROM assistant_messages WHERE (${owners.join(" OR ")}) ORDER BY created_at DESC, rowid DESC LIMIT ?`)
    .all(...args, safeLimit) as Array<Record<string, unknown>>;
  return rows.reverse().map((row) => ({
    id: row.id as string,
    role: row.role as AssistantMessage["role"],
    content: row.content as string,
    createdAt: row.created_at as string,
  }));
}

// ---------- audit ----------

export function addAudit(userId: string | null, action: string, ip: string | null): void {
  getDb()
    .prepare("INSERT INTO audit_events (id, user_id, action, ip, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(randomId(), userId, action, ip, nowIso());
}

// ---------- report stats ----------

export function reportCounts(reportId: string) {
  const rows = getDb()
    .prepare("SELECT computed_status AS s, COUNT(*) AS n FROM tests WHERE report_id = ? GROUP BY computed_status")
    .all(reportId) as Array<{ s: string; n: number }>;
  const counts = { total: 0, within: 0, above: 0, below: 0, unknown: 0, needsReview: 0 };
  for (const r of rows) {
    const key = r.s as keyof typeof counts;
    if (key in counts) counts[key] = r.n;
    counts.total += r.n;
  }
  const needs = getDb()
    .prepare("SELECT COUNT(*) AS n FROM tests WHERE report_id = ? AND needs_review = 1")
    .get(reportId) as { n: number };
  counts.needsReview = needs.n;
  return counts;
}

// ---------- admin ----------

export interface AdminUserStats {
  user: UserRow;
  reports: number;
  files: number;
  tests: number;
  chatMessages: number;
}

export function listAdminUsers(): AdminUserStats[] {
  const users = (getDb()
    .prepare("SELECT * FROM users ORDER BY created_at DESC")
    .all() as Record<string, unknown>[]).map(rowToUser);
  const stats = users.map((user) => {
    const reports = getDb()
      .prepare("SELECT COUNT(*) AS n FROM reports WHERE user_id = ?")
      .get(user.id) as { n: number };
    const files = getDb()
      .prepare(
        `SELECT COUNT(*) AS n FROM report_files f
         JOIN reports r ON r.id = f.report_id
         WHERE r.user_id = ?`
      )
      .get(user.id) as { n: number };
    const tests = getDb()
      .prepare(
        `SELECT COUNT(*) AS n FROM tests t
         JOIN reports r ON r.id = t.report_id
         WHERE r.user_id = ?`
      )
      .get(user.id) as { n: number };
    const chatMessages = getDb()
      .prepare(
        `SELECT COUNT(*) AS n FROM chat_messages c
         JOIN reports r ON r.id = c.report_id
         WHERE r.user_id = ?`
      )
      .get(user.id) as { n: number };
    return { user, reports: reports.n, files: files.n, tests: tests.n, chatMessages: chatMessages.n };
  });
  return stats;
}

/** All reports owned by an account (for the admin panel). */
export function listReportsByUser(userId: string): Report[] {
  const rows = getDb()
    .prepare("SELECT * FROM reports WHERE user_id = ? ORDER BY created_at DESC")
    .all(userId) as Array<Record<string, unknown>>;
  return rows.map(rowToReport);
}

/** Guest reports too, so admins can see everything. */
export function listAllReports(): Report[] {
  const rows = getDb()
    .prepare("SELECT * FROM reports ORDER BY created_at DESC")
    .all() as Array<Record<string, unknown>>;
  return rows.map(rowToReport);
}
