import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "@/components/toaster";
import { APP_NAME } from "@/lib/constants";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: "Club & community management platform",
  // Kept in public/, not app/: an app/favicon.ico is added to every page, ahead of a club's own icon (o/[slug]/app/layout.tsx).
  icons: { icon: { url: "/favicon.ico?v=2", sizes: "64x64", type: "image/x-icon" }, apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#0b1f4d",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        {process.env.DEMO_MODE === "1" && (
          <div className="relative z-50 bg-amber-400 px-4 py-1.5 text-center text-xs font-medium text-amber-950">
            Demo mode: sample data only. Changes are temporary and reset automatically. Do not enter real information.
          </div>
        )}
        {children}
        <Toaster />
      </body>
    </html>
  );
}
