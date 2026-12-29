import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, renewedToken, sessionCookie, verifyToken, type AnySession } from "@/lib/auth/jwt";

/** Lets the request through and keeps the session going. Page loads only: a Logout (POST) must not get its cookie back. */
async function pass(req: NextRequest, cookie: string, s: AnySession) {
  const res = NextResponse.next();
  const token = req.method === "GET" ? await renewedToken(s) : null;
  if (token) res.cookies.set(cookie, token, sessionCookie());
  return res;
}

// Lightweight gate: redirects to the right login page when the realm cookie is missing/invalid.
// Full checks (org match, subscription, role) happen in server layouts/actions.
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/admin")) {
    if (pathname === "/admin/login") return NextResponse.next();
    const s = await verifyToken<AnySession>(req.cookies.get(COOKIE.super)?.value);
    if (s?.realm !== "super") return NextResponse.redirect(new URL("/admin/login", req.url));
    return pass(req, COOKIE.super, s);
  }

  const m = pathname.match(/^\/o\/([a-z0-9-]+)\/(admin|app)(\/.*)?$/);
  if (m) {
    const [, slug, area, rest = ""] = m;
    if (rest === "/login" || rest.startsWith("/login/")) return NextResponse.next();
    const cookie = area === "admin" ? COOKIE.org : COOKIE.member;
    const s = await verifyToken<AnySession>(req.cookies.get(cookie)?.value);
    const ok = s && s.realm === (area === "admin" ? "org" : "member") && "slug" in s && s.slug === slug;
    if (!ok) return NextResponse.redirect(new URL(`/o/${slug}/${area}/login`, req.url));
    return pass(req, cookie, s);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/o/:slug/admin/:path*", "/o/:slug/app/:path*"],
};
