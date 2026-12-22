import "server-only";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { after } from "next/server";
import { get, list, put, del } from "@vercel/blob";
import { generateVAPIDKeys, sendNotification, type VapidKeys } from "web-push";
import { DEMO_MODE, db } from "@/lib/db";

/**
 * Web Push for the member app.
 *
 * VAPID keys come from VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY when set. Otherwise they are generated once and kept
 * in the app's own private storage (a private Vercel Blob when connected, else push/vapid.json beside the uploads folder),
 * so push works without extra configuration.
 *
 * Subscriptions live in the PushSubscription table. Demo deployments keep each server instance's SQLite copy in
 * /tmp, which is not shared, so there they are kept in the private Blob store instead.
 */

export type PushPayload = { title: string; body: string; url: string; tag?: string };
export type StoredSub = { orgId: number; memberId: number; endpoint: string; p256dh: string; auth: string };

const blobPrivate = () => !!process.env.BLOB_READ_WRITE_TOKEN && process.env.BLOB_ACCESS !== "public";
const subsInBlob = () => DEMO_MODE && blobPrivate();
const SUBJECT = process.env.VAPID_SUBJECT || "mailto:notifications@example.com";

async function readBlobJson<T>(pathname: string): Promise<T | null> {
  try {
    const res = await get(pathname, { access: "private" });
    if (!res || res.statusCode !== 200) return null;
    return JSON.parse(await new Response(res.stream).text()) as T;
  } catch {
    return null;
  }
}

async function loadKeys(): Promise<VapidKeys | null> {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  if (blobPrivate()) {
    const name = "push/vapid.json";
    const existing = await readBlobJson<VapidKeys>(name);
    if (existing?.publicKey) return existing;
    const fresh = generateVAPIDKeys();
    try {
      // allowOverwrite: false — if another instance won the race, use its keys
      await put(name, JSON.stringify(fresh), { access: "private", addRandomSuffix: false, allowOverwrite: false, contentType: "application/json" });
      return fresh;
    } catch {
      return readBlobJson<VapidKeys>(name);
    }
  }
  if (process.env.VERCEL) return null; // no shared private storage to keep generated keys in
  // Kept beside the uploads folder (UPLOAD_DIR), which lives outside the app folder on hosts that replace it on redeploy.
  const file = path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.UPLOAD_DIR || "storage/uploads", "..", "push", "vapid.json");
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8")) as VapidKeys;
  const fresh = generateVAPIDKeys();
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(fresh));
  return fresh;
}

let keysPromise: Promise<VapidKeys | null> | null = null;
function vapidKeys() {
  keysPromise ??= loadKeys().catch((e) => {
    console.error("[push] VAPID keys unavailable:", e);
    keysPromise = null;
    return null;
  });
  return keysPromise;
}

/** Public key the browser needs to subscribe; null when push is not available on this deployment. */
export async function pushPublicKey() {
  return (await vapidKeys())?.publicKey ?? null;
}

/* ───────── subscription store ───────── */

const subPath = (orgId: number, memberId: number, endpoint: string) => `push/subs/${orgId}/${memberId}/${createHash("sha256").update(endpoint).digest("hex").slice(0, 32)}.json`;

export async function saveSubscription(sub: StoredSub, userAgent: string | null) {
  if (subsInBlob()) {
    await put(subPath(sub.orgId, sub.memberId, sub.endpoint), JSON.stringify(sub), { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json" });
    return;
  }
  const data = { orgId: sub.orgId, memberId: sub.memberId, p256dh: sub.p256dh, auth: sub.auth, userAgent: userAgent?.slice(0, 255) ?? null };
  await db.pushSubscription.upsert({ where: { endpoint: sub.endpoint }, create: { endpoint: sub.endpoint, ...data }, update: data });
}

export async function removeSubscription(sub: Pick<StoredSub, "orgId" | "memberId" | "endpoint">) {
  if (subsInBlob()) {
    await del(subPath(sub.orgId, sub.memberId, sub.endpoint)).catch(() => {});
    return;
  }
  await db.pushSubscription.deleteMany({ where: { endpoint: sub.endpoint, orgId: sub.orgId, memberId: sub.memberId } });
}

async function findSubscriptions(orgId: number, memberIds: number[]): Promise<StoredSub[]> {
  if (!memberIds.length) return [];
  if (!subsInBlob()) return db.pushSubscription.findMany({ where: { orgId, memberId: { in: memberIds } }, select: { orgId: true, memberId: true, endpoint: true, p256dh: true, auth: true } });
  const wanted = new Set(memberIds);
  const paths: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: `push/subs/${orgId}/`, cursor, limit: 1000 });
    for (const b of page.blobs) if (wanted.has(Number(b.pathname.split("/")[3]))) paths.push(b.pathname);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  const subs = await Promise.all(paths.map((p) => readBlobJson<StoredSub>(p)));
  return subs.filter((s): s is StoredSub => !!s?.endpoint);
}

export async function hasSubscription(orgId: number, memberId: number, endpoint: string) {
  if (subsInBlob()) return !!(await readBlobJson<StoredSub>(subPath(orgId, memberId, endpoint)));
  return (await db.pushSubscription.count({ where: { orgId, memberId, endpoint } })) > 0;
}

/* ───────── sending ───────── */

/** Sends to every device of the given members. Returns how many deliveries the push services accepted. */
export async function sendPush(orgId: number, memberIds: number[], payload: PushPayload): Promise<number> {
  // the club's own switch (Settings › Notifications); devices stay registered while it is off
  const org = await db.organization.findUnique({ where: { id: orgId }, select: { pushEnabled: true } });
  if (!org?.pushEnabled) return 0;
  const keys = await vapidKeys();
  if (!keys) return 0;
  const subs = await findSubscriptions(orgId, [...new Set(memberIds)]);
  const body = JSON.stringify(payload);
  const results = await Promise.all(
    subs.map((s) =>
      sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, {
        vapidDetails: { subject: SUBJECT, publicKey: keys.publicKey, privateKey: keys.privateKey },
        TTL: 60 * 60 * 24,
        urgency: "normal",
        timeout: 10_000,
      }).then(
        () => 1,
        async (e: { statusCode?: number }) => {
          // 404/410: the browser dropped this subscription — forget it
          if (e?.statusCode === 404 || e?.statusCode === 410) await removeSubscription(s).catch(() => {});
          else console.error("[push] send failed:", e?.statusCode ?? e);
          return 0;
        },
      ),
    ),
  );
  return results.reduce<number>((a, b) => a + b, 0);
}

/** Queues a push to run after the response is sent, so admin actions stay fast. */
export function queuePush(orgId: number, memberIds: number[] | (() => Promise<number[]>), payload: PushPayload) {
  after(async () => {
    try {
      const ids = typeof memberIds === "function" ? await memberIds() : memberIds;
      await sendPush(orgId, ids, payload);
    } catch (e) {
      console.error("[push] queue failed:", e);
    }
  });
}

/** How many active members can be reached, for Settings › Notifications. */
export async function pushReach(orgId: number) {
  const ids = await activeMemberIds(orgId);
  const subs = await findSubscriptions(orgId, ids);
  return { members: ids.length, reached: new Set(subs.map((s) => s.memberId)).size, devices: subs.length };
}

/* ───────── audiences ───────── */

export async function activeMemberIds(orgId: number) {
  return (await db.member.findMany({ where: { orgId, status: "ACTIVE" }, select: { id: true } })).map((m) => m.id);
}

/** Members a notice is addressed to (same rules as the member app's notice list). */
export async function noticeAudience(orgId: number, type: string, ref: number | null) {
  if (type === "CATEGORY" && ref) return (await db.member.findMany({ where: { orgId, status: "ACTIVE", categoryId: ref }, select: { id: true } })).map((m) => m.id);
  if (type === "COMMITTEE" && ref) return (await db.committeeMember.findMany({ where: { committeeId: ref, committee: { orgId }, member: { status: "ACTIVE" } }, select: { memberId: true } })).map((m) => m.memberId);
  return activeMemberIds(orgId);
}

/** Plain-text preview of a notice body for the notification. */
export function textPreview(html: string, max = 120) {
  const t = html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}
