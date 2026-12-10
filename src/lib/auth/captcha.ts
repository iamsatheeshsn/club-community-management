import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { COOKIE } from "./jwt";

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const TTL_MS = 5 * 60 * 1000;

function sign(answer: string, exp: number) {
  return createHmac("sha256", process.env.AUTH_SECRET ?? "")
    .update(`${answer.toUpperCase()}|${exp}`)
    .digest("hex");
}

/** Builds an SVG captcha and stores a signed answer hash in a short-lived cookie. */
export async function createCaptcha(): Promise<string> {
  const text = Array.from({ length: 5 }, () => CHARS[randomInt(CHARS.length)]).join("");
  const exp = Date.now() + TTL_MS;
  (await cookies()).set(COOKIE.captcha, `${exp}.${sign(text, exp)}`, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: TTL_MS / 1000,
  });
  const w = 160;
  const h = 48;
  const lines = Array.from({ length: 5 }, () => {
    const c = ["#93c5fd", "#60a5fa", "#a5b4fc"][randomInt(3)];
    return `<path d="M${randomInt(w)} ${randomInt(h)} Q ${randomInt(w)} ${randomInt(h)} ${randomInt(w)} ${randomInt(h)}" stroke="${c}" stroke-width="1.5" fill="none"/>`;
  }).join("");
  const glyphs = text
    .split("")
    .map((ch, i) => {
      const x = 18 + i * 28;
      const y = 32 + randomInt(7) - 3;
      const rot = randomInt(36) - 18;
      return `<text x="${x}" y="${y}" transform="rotate(${rot} ${x} ${y})" font-family="Verdana, sans-serif" font-size="26" font-weight="700" fill="#1e3a8a">${ch}</text>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" rx="8" fill="#eff6ff"/>${lines}${glyphs}</svg>`;
}

export async function verifyCaptcha(input: string): Promise<boolean> {
  const jar = await cookies();
  const raw = jar.get(COOKIE.captcha)?.value;
  jar.delete(COOKIE.captcha); // single use
  // Local automated testing only; never honoured in production builds.
  if (process.env.NODE_ENV !== "production" && process.env.CAPTCHA_BYPASS === "1") return true;
  if (!raw || !input) return false;
  const [expStr, mac] = raw.split(".");
  const exp = Number(expStr);
  if (!exp || Date.now() > exp || !mac) return false;
  const expected = Buffer.from(sign(input.trim(), exp));
  const got = Buffer.from(mac);
  return expected.length === got.length && timingSafeEqual(expected, got);
}
