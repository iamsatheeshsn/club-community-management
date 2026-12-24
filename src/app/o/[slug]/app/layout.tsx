import type { Metadata, Viewport } from "next";
import { InstallGate } from "@/components/install-app";
import { getOrgBySlug } from "@/lib/auth/session";
import { homeIconUrl } from "@/lib/club-icon";
import { db } from "@/lib/db";
import { fileUrl } from "@/lib/storage";

// Shared by the member login, PIN and app pages, so the app can be installed from any of them.
export async function generateMetadata({ params }: LayoutProps<"/o/[slug]/app">): Promise<Metadata> {
  const { slug } = await params;
  const org = await getOrgBySlug(slug);
  return {
    // the club's own logo in the browser tab and on the iPhone home screen; without one, the CommunityOS icons of the root layout stay
    ...(org?.logoFileId && { icons: { icon: { url: `/o/${slug}/favicon.png?v=${org.logoFileId}`, type: "image/png", sizes: "64x64" }, apple: homeIconUrl(org, "apple-180.png") } }),
    manifest: `/o/${slug}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: "Member App", statusBarStyle: "default" },
  };
}

// "cover": the page reaches the real screen edge, so the bottom menu also fills the strip under the phone's home bar
export const viewport: Viewport = { themeColor: "#0b1f4d", viewportFit: "cover" };

// iPhone/iPad home-screen apps report navigator.standalone; mark <html> before paint so the gate never flashes.
// It also catches the browser's one-time "can install" event before the page's JS loads, so the Install App
// button can always open the real install prompt (Chrome / Edge / Samsung Internet).
const STANDALONE_JS = `if(navigator.standalone||matchMedia("(display-mode: standalone)").matches||matchMedia("(display-mode: fullscreen)").matches)document.documentElement.setAttribute("data-standalone","");addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__cosBip=e;dispatchEvent(new Event("cos-bip"))});`;

/**
 * Members must install the app: in a normal browser tab only the install gate is shown (login included);
 * opened from the home screen (standalone), the real pages are. Switched by CSS (.pwa-app / .pwa-gate).
 */
export default async function MemberAppLayout({ children, params }: LayoutProps<"/o/[slug]/app">) {
  const { slug } = await params;
  const org = await db.organization.findUnique({ where: { slug }, select: { slug: true, name: true, logoFileId: true } });
  if (!org) return children;
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: STANDALONE_JS }} />
      <div className="pwa-app">{children}</div>
      <div className="pwa-gate">
        <InstallGate appName={org.name} logo={fileUrl(org.logoFileId)} icon={homeIconUrl(org, "192.png")} />
      </div>
    </>
  );
}
