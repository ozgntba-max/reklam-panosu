import type { Metadata, Viewport } from "next";
import { Fraunces, Outfit } from "next/font/google";
import { Gate, Shell } from "@/components/shell";
import { currentViewer } from "@/lib/viewer";
import "./globals.css";

const outfit = Outfit({ subsets: ["latin", "latin-ext"], variable: "--font-ui", display: "swap" });
const fraunces = Fraunces({ subsets: ["latin", "latin-ext"], variable: "--font-display", display: "swap" });

export const metadata: Metadata = {
  title: "Reklam Panosu",
  description: "Meta ve Google reklamlarını tek yerden izle, yorumla ve onayınla yönet.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#241c16",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await currentViewer();
  return (
    <html lang="tr" className={`${outfit.variable} ${fraunces.variable}`}>
      <body>
        {viewer ? <Shell name={viewer.name}>{children}</Shell> : <Gate />}
      </body>
    </html>
  );
}
