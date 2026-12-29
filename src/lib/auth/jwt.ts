// Edge/Node-safe JWT helpers (used by proxy.ts and server code).
import { SignJWT, jwtVerify } from "jose";

export const COOKIE = {
  super: "cc_super",
  org: "cc_org",
  member: "cc_member",
  captcha: "cc_captcha",
} as const;

export type SuperSession = { realm: "super"; uid: number; name: string };
export type OrgSession = { realm: "org"; uid: number; orgId: number; slug: string; role: string; name: string };
export type MemberSession = { realm: "member"; uid: number; orgId: number; slug: string; name: string };
export type AnySession = SuperSession | OrgSession | MemberSession;

/**
 * People stay signed in until they click Logout. Browsers keep a cookie for at most 400 days, so sessions get that
 * and proxy.ts renews them while the app is used (see renewedToken).
 */
export const SESSION_MAX_AGE = 400 * 86400;
const RENEW_AFTER = 86400;

export const sessionCookie = () => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_MAX_AGE,
});

/** Signing secret: AUTH_SECRET, or in demo builds a random one generated at build time. */
export function authSecret() {
  const s = process.env.AUTH_SECRET || process.env.DEMO_AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET is missing or too short (set it in .env)");
  return s;
}

function key() {
  return new TextEncoder().encode(authSecret());
}

export async function signToken(payload: Record<string, unknown>, maxAgeSec = SESSION_MAX_AGE) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + maxAgeSec)
    .sign(key());
}

export async function verifyToken<T = AnySession>(token: string | undefined): Promise<T | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return payload as T;
  } catch {
    return null;
  }
}

/** A fresh token for a valid session issued over a day ago (or with an older, shorter lifetime); null when not due yet. */
export async function renewedToken(session: AnySession) {
  const { iat = 0, exp = 0, ...payload } = session as AnySession & { iat?: number; exp?: number };
  const now = Math.floor(Date.now() / 1000);
  if (now - iat < RENEW_AFTER && exp - iat >= SESSION_MAX_AGE) return null;
  return signToken(payload);
}
