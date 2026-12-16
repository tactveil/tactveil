import type { Metadata, Viewport } from "next";
import { Instrument_Sans, JetBrains_Mono } from "next/font/google";
import { SiteFooter, SiteHeader } from "@/components/Site";
import "./globals.css";

const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-instrument", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });

// Per-request CSP nonces (proxy.ts) require dynamic rendering: static HTML cannot carry a fresh nonce.
export const dynamic = "force-dynamic";

const SITE = process.env.TACTVEIL_ORIGIN ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Tactveil: biometric security that never sees a biometric", template: "%s | Tactveil" },
  description:
    "Passkey authentication, action-bound authorization, zero-knowledge private authorization and post-quantum signatures for your application, in a few lines of code.",
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: "Tactveil", url: SITE },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#080A0F", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body className="min-h-dvh overflow-x-clip">
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
