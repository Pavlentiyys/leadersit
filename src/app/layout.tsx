import type { Metadata, Viewport } from "next";
import { Alegreya, Onest } from "next/font/google";
import { MarbleTextures } from "@/components/ebru/marble-textures";
import "./globals.css";

// Fetched at build time and served from our own origin (no runtime third-party requests, 152-ФЗ).
const alegreya = Alegreya({ subsets: ["latin", "cyrillic"], variable: "--font-alegreya", display: "swap" });
const onest = Onest({ subsets: ["latin", "cyrillic"], variable: "--font-onest", display: "swap" });

export const metadata: Metadata = {
  title: { default: "CatHead — курс «Лидерство в IT»", template: "%s · CatHead" },
  description: "Научись вести команду, даже если это коты. Каждое решение оставляет след.",
};

export const viewport: Viewport = { themeColor: "#f6f2ea" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" className={`${alegreya.variable} ${onest.variable} h-full antialiased`}>
      <body className="paper-grain flex min-h-[100dvh] flex-col">
        <MarbleTextures />
        {children}
      </body>
    </html>
  );
}
