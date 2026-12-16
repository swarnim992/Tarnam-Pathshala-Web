import type { Metadata, Viewport } from "next";
import "./globals.css";
import { HtmlLang } from "@/components/html-lang";
import { DEFAULT_LANG } from "@/lib/i18n/config";

export const metadata: Metadata = {
  title: "तारणम् पाठशाला, शिरपुर | Taranam Pathshala",
  description: "A thoughtful learning space for Jainism teachers and students.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang={DEFAULT_LANG}>
      <body>{children}<HtmlLang /></body>
    </html>
  );
}
