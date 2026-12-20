import { headers } from "next/headers";
import { NextResponse } from "next/server";

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

/** Simple in-memory fixed-window rate limiter (per key). */
export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }
  b.count += 1;
  if (b.count > limit) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((b.resetAt - now) / 1000)) };
  }
  // Opportunistic cleanup
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (v.resetAt <= now) buckets.delete(k);
    }
  }
  return { ok: true, retryAfterSec: 0 };
}

/** Returns the client IP, honouring the nginx X-Real-IP header. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const real = h.get("x-real-ip");
  if (real) return real;
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return "unknown";
}

/**
 * CSRF defence: state-changing requests must come from the same origin.
 * The session cookie is SameSite=Lax, so this is a second layer.
 */
export async function isSameOrigin(origin: string | null): Promise<boolean> {
  if (!origin) return false;
  const host = (await headers()).get("host");
  if (!host) return false;
  try {
    const o = new URL(origin);
    return o.host === host && (o.protocol === "https:" || o.protocol === "http:");
  } catch {
    return false;
  }
}

export function jsonError(message: string, status = 400, extra: Record<string, unknown> = {}): NextResponse {
  return NextResponse.json({ ok: false, error: message, ...extra }, { status });
}
