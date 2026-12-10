import { createCaptcha } from "@/lib/auth/captcha";

export async function GET() {
  const svg = await createCaptcha();
  return new Response(svg, {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "no-store" },
  });
}
