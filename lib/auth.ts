import { cookies } from "next/headers";
import { config } from "./config";
import { signToken, randomId } from "./crypto";
import { findUserById } from "./db";
import type { Locale, SessionPayload, User } from "./types";

const COOKIE = "ll_session";
const GUEST_COOKIE = "ll_guest";

export function encodeSession(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = signToken(body, config.authSecret);
  return `${body}.${sig}`;
}

export function decodeSession(value: string | undefined): SessionPayload | null {
  if (!value) return null;
  const dot = value.indexOf(".");
  if (dot <= 0) return null;
  const body = value.slice(0, dot);
  const sig = value.slice(dot + 1);
  const expected = signToken(body, config.authSecret);
  if (sig.length !== expected.length) return null;
  if (sig !== expected) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if (!payload.uid || typeof payload.exp !== "number") return null;
    if (payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch {
    return null;
  }
}

export function createSessionCookie(uid: string): string {
  const payload: SessionPayload = {
    uid,
    exp: Math.floor(Date.now() / 1000) + config.sessionTtlSec,
  };
  return encodeSession(payload);
}

export function sessionCookieOptions(): Record<string, string | boolean> {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: config.isProd,
    path: "/",
    maxAge: String(config.sessionTtlSec),
  };
}

export async function getSessionUser(): Promise<User | null> {
  const store = await cookies();
  const payload = decodeSession(store.get(COOKIE)?.value);
  if (!payload) return null;
  return findUserById(payload.uid) ?? null;
}

export async function requireSessionUser(): Promise<User> {
  const user = await getSessionUser();
  if (!user) throw new SessionRequiredError();
  return user;
}

// ---------- guest sessions (optional sign-in) ----------

/** Signed guest token for anonymous demo/upload sessions. */
export function encodeGuestSession(gid: string): string {
  return encodeSession({ uid: gid, exp: Math.floor(Date.now() / 1000) + config.sessionTtlSec });
}

export function decodeGuestSession(value: string | undefined): string | null {
  const payload = decodeSession(value);
  return payload?.uid ?? null;
}

export function guestCookieOptions(): Record<string, string | boolean> {
  return sessionCookieOptions();
}

/** Returns the current guest id (from the ll_guest cookie), if any. */
export async function getGuestId(): Promise<string | null> {
  const store = await cookies();
  return decodeGuestSession(store.get(GUEST_COOKIE)?.value);
}

/** Creates a fresh guest id (used by API handlers that can set cookies). */
export function newGuestId(): string {
  return randomId(24);
}

/**
 * Resolve who is acting: a signed-in user and/or a guest session.
 * Used by pages and APIs to authorize access to reports.
 */
export async function getAccessContext(): Promise<{
  user: User | null;
  userId: string | null;
  guestId: string | null;
  isAdmin: boolean;
}> {
  const user = await getSessionUser();
  const guestId = await getGuestId();
  return {
    user,
    userId: user?.id ?? null,
    guestId,
    isAdmin: user?.role === "admin",
  };
}

/** Resolve the language used by API responses for both users and guests. */
export async function getPreferredLocale(user: User | null): Promise<Locale> {
  if (user) return user.locale;
  const store = await cookies();
  return store.get("ll_locale")?.value === "ar" ? "ar" : "en";
}

export class SessionRequiredError extends Error {}

export function newSessionToken(): string {
  return randomId(32);
}
