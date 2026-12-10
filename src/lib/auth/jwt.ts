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

function key() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET is missing or too short (set it in .env)");
  return new TextEncoder().encode(s);
}

export async function signToken(payload: Record<string, unknown>, maxAgeSec: number) {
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
