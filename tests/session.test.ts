import { beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { COOKIE, renewedToken, SESSION_MAX_AGE, signToken, verifyToken, type AnySession } from "@/lib/auth/jwt";
import { proxy } from "@/proxy";

const member = { realm: "member", uid: 1, orgId: 2, slug: "demo", name: "A" };
const visit = (path: string, cookie: string, token: string, method = "GET") =>
  proxy(new NextRequest(`https://club.test${path}`, { method, headers: { cookie: `${cookie}=${token}` } }));

describe("sessions last until logout", () => {
  beforeAll(() => {
    process.env.AUTH_SECRET = "test-secret-that-is-long-enough";
  });

  it("leaves a new session alone", async () => {
    const s = await verifyToken<AnySession>(await signToken(member));
    expect(await renewedToken(s!)).toBeNull();
  });
  it("renews an older, shorter session on a page load, for members and admins", async () => {
    for (const [path, cookie, realm] of [["/o/demo/app", COOKIE.member, "member"], ["/o/demo/admin/dashboard", COOKIE.org, "org"], ["/admin/organizations", COOKIE.super, "super"]]) {
      const res = await visit(path, cookie, await signToken({ ...member, realm }, 3600));
      const set = res.cookies.get(cookie)!;
      expect(set.maxAge).toBe(SESSION_MAX_AGE);
      expect(await verifyToken(set.value)).toMatchObject({ ...member, realm });
    }
  });
  it("does not renew on a POST, so Logout stays logged out", async () => {
    const res = await visit("/o/demo/app", COOKIE.member, await signToken(member, 3600), "POST");
    expect(res.cookies.get(COOKIE.member)).toBeUndefined();
  });
  it("still sends an invalid session to the login page", async () => {
    const res = await visit("/o/demo/app", COOKIE.member, "nonsense");
    expect(res.headers.get("location")).toBe("https://club.test/o/demo/app/login");
  });
});
