"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { requireMember } from "@/lib/auth/session";
import { removeSubscription, saveSubscription, sendPush } from "@/lib/push";

// Only real browser push services are accepted, so a crafted "subscription" can't make the server call other hosts.
const PUSH_HOSTS = [".googleapis.com", ".mozilla.com", ".mozaws.net", ".notify.windows.com", ".push.apple.com"];
const isPushHost = (url: string) => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && PUSH_HOSTS.some((h) => `.${u.hostname}`.endsWith(h));
  } catch {
    return false;
  }
};

const subSchema = z.object({
  endpoint: z.string().max(500).refine(isPushHost, "Unsupported push service"),
  keys: z.object({ p256dh: z.string().min(16).max(255), auth: z.string().min(8).max(100) }),
});

export type PushResult = { ok: boolean; message?: string };

export async function subscribePush(slug: string, raw: unknown): Promise<PushResult> {
  const { org, member } = await requireMember(slug);
  const p = subSchema.safeParse(raw);
  if (!p.success) return { ok: false, message: "This browser's push service isn't supported." };
  const ua = (await headers()).get("user-agent");
  await saveSubscription({ orgId: org.id, memberId: member.id, endpoint: p.data.endpoint, p256dh: p.data.keys.p256dh, auth: p.data.keys.auth }, ua);
  return { ok: true };
}

export async function unsubscribePush(slug: string, endpoint: string): Promise<PushResult> {
  const { org, member } = await requireMember(slug);
  if (typeof endpoint === "string" && endpoint.length <= 500) await removeSubscription({ orgId: org.id, memberId: member.id, endpoint });
  return { ok: true };
}

export async function sendTestPush(slug: string): Promise<PushResult> {
  const { org, member } = await requireMember(slug);
  if (!org.pushEnabled) return { ok: false, message: "Your club has turned off push notifications." };
  const sent = await sendPush(org.id, [member.id], {
    title: `${org.name}`,
    body: `Hi ${member.name.split(" ")[0]}, notifications are working on this device.`,
    url: `/o/${slug}/app`,
    tag: "test",
  });
  return sent ? { ok: true, message: `Test notification sent to ${sent} device${sent > 1 ? "s" : ""}.` } : { ok: false, message: "No device received it. Turn notifications off and on again." };
}
