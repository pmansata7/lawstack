import type { Metadata, Viewport } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import dynamic from "next/dynamic";
import "./globals.css";
import { BRAND_COLORS } from "@/lib/brand/mark";

const Toaster = dynamic(
  () => import("@/components/ui/sonner").then((m) => m.Toaster),
  { ssr: false },
);

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();

export const metadata: Metadata = {
  // Without a configured origin, Next.js falls back to the Vercel production URL.
  metadataBase: siteUrl ? new URL(siteUrl) : undefined,
  title: "Lawstack — Facts first. Filings that hold up.",
  description:
    "Lawstack connects facts, evidence, and draft pleadings in one litigation workspace for firms, in-house teams, and courts.",
  openGraph: { type: "website", siteName: "Lawstack" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: BRAND_COLORS.paper,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${geistMono.variable} h-full overflow-x-clip antialiased`}
    >
      <body className="min-h-full flex flex-col overflow-x-clip bg-background text-foreground selection:bg-navy-950/12 selection:text-navy-950">
        {children}
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}
