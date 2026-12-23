"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Download, EllipsisVertical, ExternalLink, Loader2, MonitorDown, Share, Smartphone, SquarePlus, X } from "lucide-react";
import { CopyButton } from "./client-bits";
import { cn } from "@/lib/format";
import { thumbUrl } from "@/lib/image-rules";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

// beforeinstallprompt fires once per page load, often before this bundle runs. The member app layout catches it
// in an inline <script> (window.__cosBip + "cos-bip" event); this module also listens in case it fires later.
let deferred: PromptEvent | null = null;
const listeners = new Set<() => void>();
// a prompt can be shown only once: forget it everywhere after use or install
const clearPrompt = () => {
  deferred = null;
  (window as Window & { __cosBip?: unknown }).__cosBip = null;
};
if (typeof window !== "undefined") {
  const w = window as Window & { __cosBip?: PromptEvent | null };
  const take = (e: PromptEvent) => {
    deferred = e;
    listeners.forEach((l) => l());
  };
  if (w.__cosBip) deferred = w.__cosBip;
  window.addEventListener("cos-bip", () => w.__cosBip && take(w.__cosBip));
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    take(e as PromptEvent);
  });
  window.addEventListener("appinstalled", () => {
    clearPrompt();
    localStorage.setItem("cos-app-installed", "1");
    listeners.forEach((l) => l());
  });
}

/** Resolves true as soon as the browser offers one-tap install, false after `ms`. */
function waitForPrompt(ms: number): Promise<boolean> {
  if (deferred) return Promise.resolve(true);
  return new Promise((resolve) => {
    const on = () => {
      if (!deferred) return;
      listeners.delete(on);
      clearTimeout(timer);
      resolve(true);
    };
    const timer = setTimeout(() => {
      listeners.delete(on);
      resolve(false);
    }, ms);
    listeners.add(on);
  });
}

/** Android: reopen this page in Chrome (leaves WhatsApp's / other apps' built-in browsers, which can't install). */
const chromeIntent = () =>
  `intent://${location.host}${location.pathname}${location.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(location.href)};end`;

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/**
 * "Install App" button for the member PWA. Uses the browser's install prompt where available (Chrome, Edge,
 * Samsung Internet, Android) and otherwise shows short Add-to-Home-Screen steps (iPhone/iPad Safari, others).
 * Hidden when already running as the installed app.
 */
export function InstallAppButton({ variant = "hero", appName, icon }: { variant?: "hero" | "card"; appName: string; icon: string }) {
  const [ready, setReady] = useState(false);
  const [canPrompt, setCanPrompt] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    const sync = () => {
      setCanPrompt(!!deferred);
      setInstalled(isStandalone());
      setReady(true);
    };
    sync();
    listeners.add(sync);
    // registering the service worker makes the app installable on more browsers
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    return () => {
      listeners.delete(sync);
    };
  }, []);

  if (!ready || installed) return null;

  const install = async () => {
    if (deferred) {
      const e = deferred;
      clearPrompt();
      setCanPrompt(false);
      await e.prompt();
      const { outcome } = await e.userChoice;
      if (outcome === "accepted") setInstalled(true);
      return;
    }
    setHelp(true);
  };

  return (
    <>
      {variant === "hero" ? (
        <button
          type="button"
          onClick={install}
          className="relative mx-auto mt-4 flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-bold text-white ring-1 ring-inset ring-white/30 backdrop-blur transition hover:bg-white/25 active:scale-95"
        >
          <Download className="h-4 w-4" /> Install App
          {canPrompt && <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_0_3px_rgba(52,211,153,0.3)]" />}
        </button>
      ) : (
        <button type="button" onClick={install} className="flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-card ring-1 ring-line/50 active:scale-[0.99]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-600 text-white shadow-lg">
            <Download className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-navy-900">Install App</span>
            <span className="block text-[11px] text-muted">Add {appName} to your home screen</span>
          </span>
        </button>
      )}
      {help && <InstallHelp onClose={() => setHelp(false)} appName={appName} icon={icon} />}
    </>
  );
}

function installSteps() {
  const ios = isIos();
  const desktop = !ios && !/Android/i.test(navigator.userAgent);
  return ios
    ? [
        { icon: Share, text: "Tap the Share button in Safari's toolbar" },
        { icon: SquarePlus, text: "Scroll down and tap “Add to Home Screen”" },
        { icon: CheckCircle2, text: "Tap “Add”, then open the app from your Home Screen" },
      ]
    : desktop
      ? [
          { icon: MonitorDown, text: "Click the install icon at the right end of the address bar" },
          { icon: EllipsisVertical, text: "Or open the browser menu and choose “Install app” / “Install this site as an app”" },
          { icon: CheckCircle2, text: "Confirm with “Install”" },
        ]
      : [
          { icon: EllipsisVertical, text: "Open the browser menu (⋮)" },
          { icon: SquarePlus, text: "Tap “Install app” or “Add to Home screen”" },
          { icon: CheckCircle2, text: "Confirm, then open the app from your home screen" },
        ];
}

function InstallHelp({ onClose, appName, icon }: { onClose: () => void; appName: string; icon: string }) {
  const ios = isIos();
  const steps = installSteps();
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-3 sm:items-center" role="dialog" aria-modal="true" aria-label="Install the app">
      <div className="animate-fade absolute inset-0 bg-navy-950/50 backdrop-blur-sm" onClick={onClose} />
      <div className="animate-pop relative w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="hero-band flex items-start gap-3 px-4 py-3.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={icon} alt="" className="relative h-11 w-11 rounded-xl shadow-lg" />
          <div className="relative min-w-0 flex-1">
            <p className="text-sm font-bold">Install {appName}</p>
            <p className="text-[11px] text-white/75">Opens full screen, works like an app and can send you notifications.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="relative rounded-lg p-1 text-white/80 hover:bg-white/15">
            <X className="h-4 w-4" />
          </button>
        </div>
        <ol className="space-y-2.5 p-4">
          {steps.map((s, i) => (
            <li key={i} className="flex items-center gap-3">
              <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100")}>
                <s.icon className="h-4 w-4" />
              </span>
              <span className="text-[13px] text-ink">
                <b className="mr-1 text-brand-700">{i + 1}.</b>
                {s.text}
              </span>
            </li>
          ))}
        </ol>
        <div className="border-t border-line bg-slate-50 px-4 py-2.5 text-[11px] text-muted">{ios ? "Use Safari: other iPhone browsers can't install apps." : "If you don't see the option, the app may already be installed."}</div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Full-screen "install first" gate for the member app. The layout shows it instead of the page whenever the
 * site is open in a normal browser tab (CSS `display-mode`), so members can only sign in and use the app once
 * it is installed and opened from the home screen.
 */
export function InstallGate({ appName, logo, icon }: { appName: string; logo?: string | null; icon: string }) {
  const [ready, setReady] = useState(false);
  const [canPrompt, setCanPrompt] = useState(false);
  const [done, setDone] = useState(false);
  const [url, setUrl] = useState("");
  const [help, setHelp] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [prompting, setPrompting] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [android, setAndroid] = useState(false);

  useEffect(() => {
    const sync = () => {
      setCanPrompt(!!deferred);
      setAndroid(/Android/i.test(navigator.userAgent));
      // the browser offers install again (e.g. after an uninstall) → it isn't installed any more
      setDone(localStorage.getItem("cos-app-installed") === "1" && !deferred);
      setUrl(window.location.href);
      setReady(true);
    };
    sync();
    listeners.add(sync);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    // Chrome/Edge can tell us the app is already installed (the browser then never offers one-tap install)
    const nav = navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> };
    nav
      .getInstalledRelatedApps?.()
      .then((apps) => {
        if (apps.length > 0) {
          localStorage.setItem("cos-app-installed", "1");
          setDone(true);
        }
      })
      .catch(() => {});
    return () => {
      listeners.delete(sync);
    };
  }, []);

  // Opens the browser's own install pop-up. Chrome only allows it from a tap (a few seconds of "user activation"),
  // so a failed call keeps the prompt and the button asks for one more tap.
  const promptNow = async () => {
    const e = deferred;
    if (!e) return false;
    setCancelled(false);
    setPrompting(true);
    try {
      await e.prompt(); // resolves once the member clicks Install or Cancel in the browser's window
    } catch {
      setPrompting(false);
      setCanPrompt(true);
      return false;
    }
    clearPrompt();
    setCanPrompt(false);
    const { outcome } = await e.userChoice;
    setPrompting(false);
    if (outcome === "accepted") setDone(true);
    else setCancelled(true);
    return true;
  };

  const install = async () => {
    if (deferred) {
      await promptNow();
      return;
    }
    // iPhone, Firefox and other browsers without one-tap install → the steps for this device
    if (isIos() || !("onbeforeinstallprompt" in window)) {
      setHelp(true);
      return;
    }
    // Chrome/Edge/Samsung only offer install after the page has been used briefly (a tap and ~30 seconds),
    // so wait for it here instead of giving up straight away.
    setStuck(false);
    setWaiting(true);
    const tapped = Date.now();
    const ok = await waitForPrompt(40_000);
    setWaiting(false);
    if (!ok) {
      setStuck(true);
      return;
    }
    if (Date.now() - tapped < 4000) await promptNow();
    else setCanPrompt(true);
  };

  const ios = ready && isIos();
  // iPhone/iPad can't install from a button: Safari's Share › Add to Home Screen. Everywhere else the guide
  // follows the Install App button; the browser-menu way is behind "No pop-up?".
  const steps = !ready
    ? []
    : ios
      ? installSteps()
      : [
          { icon: Download, text: "Tap the “Install App” button above" },
          { icon: SquarePlus, text: "Tap “Install” in the box your browser opens" },
          { icon: CheckCircle2, text: `Open ${appName} from your home screen and sign in` },
        ];

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-navy-950 via-brand-800 to-violet-700 px-5 py-10 text-white">
      <div className="bg-dots-white absolute inset-0 opacity-50 [mask-image:linear-gradient(180deg,black,transparent_75%)]" />
      <span className="glow-orb -right-16 -top-16 h-56 w-56 bg-sky-400/30" />
      <span className="glow-orb -bottom-20 -left-10 h-56 w-56 bg-fuchsia-500/25" />

      <div className="relative w-full max-w-sm">
        <div className="flex flex-col items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={thumbUrl(logo, 80) || "/icon-192.png"} alt="" className="h-20 w-20 rounded-3xl bg-white object-contain p-1.5 shadow-2xl ring-4 ring-white/20" />
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight">Install the app to continue</h1>
          <p className="mt-1.5 text-sm text-blue-100/90">
            {appName} member app works from your home screen, opens full screen and can send you notifications.
          </p>
        </div>

        <div className="mt-6 rounded-3xl bg-white p-4 text-ink shadow-2xl">
          {done ? (
            <div className="flex flex-col items-center py-3 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                <CheckCircle2 className="h-7 w-7" />
              </span>
              <p className="mt-3 font-bold text-navy-900">App installed</p>
              <p className="mt-1 text-sm text-muted">Close this browser tab and open <b className="text-navy-900">{appName}</b> from your home screen or app list to sign in.</p>
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem("cos-app-installed");
                  setDone(false);
                }}
                className="mt-3 text-xs font-semibold text-brand-700 underline">
                Not installed? Show the steps
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={install}
                disabled={waiting || prompting}
                className={cn(
                  "flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r text-base font-bold text-white shadow-lg transition active:scale-[0.98] disabled:cursor-wait",
                  canPrompt && !prompting
                    ? "from-emerald-600 to-teal-500 shadow-emerald-600/30 ring-4 ring-emerald-300/50"
                    : "from-brand-600 to-violet-600 shadow-brand-600/30",
                )}>
                {waiting || prompting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}
                {waiting ? "Getting the app ready…" : prompting ? "Finish in the install window…" : canPrompt ? "Install now" : "Install App"}
              </button>
              {prompting && (
                <p className="mt-2 rounded-xl bg-brand-50 p-2.5 text-center text-[12px] font-medium text-brand-800 ring-1 ring-inset ring-brand-100">
                  {android
                    ? "Tap “Install” in the box that opened at the bottom of the screen."
                    : "Your browser opened a small Install box at the top of the window, near the address bar. Click “Install” there."}
                </p>
              )}
              {cancelled && !prompting && (
                <p className="mt-2 text-center text-[12px] font-medium text-amber-700">Install was cancelled. Tap the button to try again.</p>
              )}
              {waiting && (
                <p className="mt-2 text-center text-[11.5px] text-muted">Your browser allows installing after a few seconds on this page. Please keep it open; the install pop-up opens by itself.</p>
              )}
              {stuck && (
                <div className="mt-3 rounded-2xl bg-amber-50 p-3 text-[12.5px] text-amber-900 ring-1 ring-inset ring-amber-200">
                  <p className="font-semibold">Your browser didn&apos;t offer to install here.</p>
                  <p className="mt-0.5 text-amber-800">It may already be installed, or this page is open inside another app.</p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {android && (
                      <a href={chromeIntent()} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3 font-semibold text-ink ring-1 ring-inset ring-amber-200">
                        <ExternalLink className="h-3.5 w-3.5" /> Open in Chrome
                      </a>
                    )}
                    <button type="button" onClick={() => setHelp(true)} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3 font-semibold text-ink ring-1 ring-inset ring-amber-200">
                      <EllipsisVertical className="h-3.5 w-3.5" /> Install from browser menu
                    </button>
                  </div>
                </div>
              )}
              <div className="mb-4" />
              <p className="mb-2.5 text-xs font-bold uppercase tracking-wide text-muted">{ios ? "How to install on iPhone" : "How to install"}</p>
              <ol className="space-y-2.5">
                {steps.map((s, i) => (
                  <li key={i} className="flex items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100">
                      <s.icon className="h-4 w-4" />
                    </span>
                    <span className="text-[13px]">
                      <b className="mr-1 text-brand-700">{i + 1}.</b>
                      {s.text}
                    </span>
                  </li>
                ))}
              </ol>
              {ready && !ios && (
                <button type="button" onClick={() => setHelp(true)} className="mt-3 text-xs font-semibold text-brand-700 underline">
                  No pop-up? Install from the browser menu
                </button>
              )}
              <p className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 p-2.5 text-[11.5px] text-muted ring-1 ring-inset ring-line">
                <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Already installed? Open {appName} from your home screen instead of this link.
              </p>
            </>
          )}
        </div>

        {!done && (
          <div className="mt-4 rounded-2xl bg-white/10 p-3 text-[12px] text-blue-50 ring-1 ring-inset ring-white/20 backdrop-blur">
            <p className="flex items-center gap-1.5 font-semibold text-white">
              <ExternalLink className="h-3.5 w-3.5" /> Opened from WhatsApp?
            </p>
            {android && (
              <a href={chromeIntent()} className="mt-2 flex h-10 items-center justify-center gap-2 rounded-xl bg-white font-semibold text-navy-900">
                <ExternalLink className="h-4 w-4" /> Open in Chrome
              </a>
            )}
            <p className="mt-2 text-blue-100/90">
              Apps can&apos;t be installed from inside WhatsApp. Tap the menu ({ios ? "or the Safari icon" : "⋮"}) and choose “Open in {ios ? "Safari" : "Chrome"}”, or copy the link and paste it in {ios ? "Safari" : "Chrome"}.
            </p>
            {url && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-1.5">
                <span className="truncate font-mono text-[11px] text-ink">{url}</span>
                <CopyButton text={url} label="Copy link" className="shrink-0 text-xs" />
              </div>
            )}
          </div>
        )}
      </div>
      {help && <InstallHelp onClose={() => setHelp(false)} appName={appName} icon={icon} />}
    </div>
  );
}
