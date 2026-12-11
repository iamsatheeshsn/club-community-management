import type { Metadata, Viewport } from "next";

// Shared by the member login, PIN and app pages, so the app can be installed from any of them.
export async function generateMetadata({ params }: LayoutProps<"/o/[slug]/app">): Promise<Metadata> {
  const { slug } = await params;
  return {
    manifest: `/o/${slug}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: "Member App", statusBarStyle: "default" },
    icons: { apple: "/apple-touch-icon.png" },
  };
}

export const viewport: Viewport = { themeColor: "#0b1f4d" };

export default function MemberAppLayout({ children }: LayoutProps<"/o/[slug]/app">) {
  return children;
}
