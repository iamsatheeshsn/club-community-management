"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { BellOff, BellRing, Loader2, Send, Share, SquarePlus, X } from "lucide-react";
import { sendTestPush, subscribePush, unsubscribePush } from "@/server/push";
import { cn } from "@/lib/format";

type State = "loading" | "unsupported" | "install" | "denied" | "off" | "on" | "unavailable";

function urlB64ToUint8Array(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

async function registration() {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (!existing) await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  return navigator.serviceWorker.ready;
}

/** Set when the member turns alerts off for this device under Profile, so they are not switched on again for them. */
const offKey = (slug: string) => `cos-push-off:${slug}`;

/** Registers this device for alerts. Needs notification permission to have been given already. */
async function subscribeDevice(slug: string, publicKey: string) {
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  const key = urlB64ToUint8Array(publicKey);
  const k = sub?.options.applicationServerKey;
  if (sub && !(k && new Uint8Array(k).every((b, i) => b === key[i]))) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const res = await subscribePush(slug, sub.toJSON());
  if (!res.ok) await sub.unsubscribe();
  return res;
}

function usePush(slug: string, publicKey: string | null) {
  const [state, setState] = useState<State>("loading");
  const [busy, startBusy] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const refresh = useCallback(async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setState(isIos() && !isStandalone() ? "install" : "unsupported");
      return;
    }
    if (!publicKey) return setState("unavailable");
    if (Notification.permission === "denied") return setState("denied");
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    if (sub && Notification.permission === "granted") {
      setState("on");
      // keep the server copy in step (once per app session) — covers rotated or server-side-cleared subscriptions
      const key = `cos-push-sync:${slug}`;
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, "1");
        subscribePush(slug, sub.toJSON()).catch(() => {});
      }
    } else if (Notification.permission === "granted" && localStorage.getItem(offKey(slug)) !== "1") {
      // This device already allowed alerts but isn't registered (app reinstalled, new sign-in, expired): nothing to ask.
      const res = await subscribeDevice(slug, publicKey).catch(() => ({ ok: false }));
      setState(res.ok ? "on" : "off");
    } else setState("off");
  }, [slug, publicKey]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser-only push state after mount
    refresh().catch(() => setState("unsupported"));
  }, [refresh]);

  const enable = () =>
    startBusy(async () => {
      setMsg(null);
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          setState(perm === "denied" ? "denied" : "off");
          return;
        }
        const res = await subscribeDevice(slug, publicKey!);
        if (!res.ok) {
          setMsg({ ok: false, text: res.message ?? "Couldn't turn on notifications." });
          return setState("off");
        }
        localStorage.removeItem(offKey(slug));
        setState("on");
        setMsg({ ok: true, text: "Notifications are on for this device." });
      } catch {
        setMsg({ ok: false, text: "Couldn't turn on notifications on this device." });
      }
    });

  const disable = () =>
    startBusy(async () => {
      setMsg(null);
      localStorage.setItem(offKey(slug), "1");
      const reg = await registration();
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await unsubscribePush(slug, sub.endpoint).catch(() => {});
        await sub.unsubscribe().catch(() => {});
      }
      setState("off");
      setMsg({ ok: true, text: "Notifications are off for this device." });
    });

  const test = () =>
    startBusy(async () => {
      const res = await sendTestPush(slug);
      setMsg({ ok: res.ok, text: res.message ?? "" });
    });

  return { state, busy, msg, enable, disable, test };
}

/** Home-screen prompt, only for devices that have not given permission yet. The club has alerts on (Settings ›
 *  Notifications), but every phone asks its owner once, so the wording asks for that permission, not to "turn on". */
export function PushBanner({ slug, publicKey }: { slug: string; publicKey: string | null }) {
  const { state, busy, msg, enable } = usePush(slug, publicKey);
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- dismissal is stored in localStorage
    setHidden(localStorage.getItem("cos-push-dismissed") === "1" || localStorage.getItem(offKey(slug)) === "1");
  }, [slug]);
  // Notifications are on by default: the browser still has to ask the member once, and only lets a page ask
  // on a tap. So the first tap on the home screen asks, unless they dismissed this banner before.
  const card = useRef<HTMLDivElement>(null);
  const askOnTap = useEffectEvent((e: MouseEvent) => {
    if (card.current?.contains(e.target as Node)) return; // the banner's own buttons
    localStorage.setItem("cos-push-asked", "1");
    enable();
  });
  const mayAsk = !hidden && state === "off";
  useEffect(() => {
    if (!mayAsk || Notification.permission !== "default" || localStorage.getItem("cos-push-asked") === "1") return;
    document.addEventListener("click", askOnTap, { once: true, capture: true });
    return () => document.removeEventListener("click", askOnTap, { capture: true });
  }, [mayAsk]);
  if (hidden || !(state === "off" || state === "install") || msg?.ok) return null;
  const dismiss = () => {
    localStorage.setItem("cos-push-dismissed", "1");
    setHidden(true);
  };
  return (
    <div ref={card} className="animate-pop relative flex items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-r from-violet-600 via-indigo-600 to-brand-600 p-3 pr-8 text-white shadow-lg shadow-indigo-900/20">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-inset ring-white/25">
        <BellRing className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-bold leading-tight">{state === "install" ? "Get club alerts on your iPhone" : "Allow alerts on this phone"}</p>
        {state === "install" ? (
          <p className="mt-0.5 text-[11px] leading-snug text-white/80">
            Tap <Share className="inline h-3 w-3" /> Share, then <SquarePlus className="inline h-3 w-3" /> Add to Home Screen. Open the app from there to allow alerts.
          </p>
        ) : (
          <p className="mt-0.5 text-[11px] leading-snug text-white/80">{msg?.text ?? "Your club has alerts on. Your phone just needs your OK, once."}</p>
        )}
      </div>
      {state === "off" && (
        <button type="button" onClick={enable} disabled={busy} className="flex h-8 shrink-0 items-center gap-1 rounded-lg bg-white px-3 text-xs font-bold text-indigo-700 shadow-sm active:scale-95 disabled:opacity-70">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Allow"}
        </button>
      )}
      <button type="button" onClick={dismiss} aria-label="Dismiss" className="absolute right-1.5 top-1.5 rounded-md p-1 text-white/70 hover:bg-white/15 hover:text-white">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/** Settings card: on/off switch, test button and help for blocked or unsupported browsers. */
export function PushSettings({ slug, publicKey, clubOff }: { slug: string; publicKey: string | null; clubOff: boolean }) {
  const { state, busy, msg, enable, disable, test } = usePush(slug, publicKey);
  const on = state === "on" && !clubOff;
  const help: Partial<Record<State, string>> = {
    loading: "Checking this device…",
    unsupported: "This browser doesn't support push notifications. Try Chrome, Edge, Firefox or Safari.",
    install: "On iPhone/iPad, add this app to your Home Screen (Share → Add to Home Screen), then open it from there to turn on notifications.",
    denied: "Notifications are blocked for this site. Allow them in your browser's site settings, then come back here.",
    unavailable: "Push notifications aren't set up on this server yet.",
    off: "Get an alert on this device for new notices, meeting invitations, events and payment updates.",
    on: "This device will get alerts for new notices, meeting invitations, events and payment updates.",
  };
  return (
    <div className="rounded-2xl bg-white p-3 shadow-card ring-1 ring-line/50">
      <div className="flex items-center gap-3">
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", on ? "bg-violet-50 text-violet-600" : "bg-slate-100 text-slate-500")}>
          {on ? <BellRing className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-navy-900">Push notifications</p>
          <p className="text-[11px] text-muted">{clubOff ? "Turned off by your club" : on ? "On for this device" : state === "loading" ? "Checking…" : "Off"}</p>
        </div>
        {!clubOff && (state === "on" || state === "off") && (
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label="Push notifications"
            disabled={busy}
            onClick={on ? disable : enable}
            className={cn("relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-60", on ? "bg-gradient-to-r from-violet-500 to-brand-600" : "bg-slate-300")}
          >
            <span className={cn("absolute top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white shadow transition-all", on ? "left-6" : "left-1")}>
              {busy && <Loader2 className="h-3 w-3 animate-spin text-brand-600" />}
            </span>
          </button>
        )}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">{clubOff ? "Your club has turned off push notifications for everyone. New notices and updates still show under the bell in this app." : help[state]}</p>
      {msg && <p className={cn("mt-2 rounded-lg px-2.5 py-1.5 text-xs font-medium", msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700")}>{msg.text}</p>}
      {on && (
        <button type="button" onClick={test} disabled={busy} className="mt-2 flex h-8 items-center gap-1.5 rounded-lg bg-brand-50 px-3 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-100 active:scale-95 disabled:opacity-60">
          <Send className="h-3.5 w-3.5" /> Send a test notification
        </button>
      )}
    </div>
  );
}
