import type { Metadata, Viewport } from "next";
import { Mukta, Tiro_Devanagari_Hindi } from "next/font/google";
import "./globals.css";
import { HtmlLang } from "@/components/html-lang";
import { TextSizeInit } from "@/components/text-size";
import { DEFAULT_LANG } from "@/lib/i18n/config";

const heading = Tiro_Devanagari_Hindi({ subsets: ["devanagari", "latin"], weight: "400", variable: "--font-heading", display: "swap" });
const body = Mukta({ subsets: ["devanagari", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: "तारणम् पाठशाला, शिरपुर | Taranam Pathshala",
  description: "रोज़ का स्वाध्याय प्रश्नोत्तरी, तारणम् पाठशाला, शिरपुर। Daily swadhyay quizzes for Taranam Pathshala, Shirpur.",
  applicationName: "तारणम् पाठशाला",
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "तारणम्", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#7A1F1F",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang={DEFAULT_LANG} className={`${heading.variable} ${body.variable}`}>
      <body>{children}<HtmlLang /><TextSizeInit /></body>
    </html>
  );
}
