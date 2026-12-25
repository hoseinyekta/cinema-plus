import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/vazirmatn";
import "./globals.css";
import Providers from "./providers";
import Header from "@/components/Header";

export const metadata: Metadata = {
  title: "سینماپلاس | رزرو بلیت سینما با نقشه سه‌بعدی سالن",
  description: "رزرو آنلاین بلیت سینما، انتخاب صندلی با پیش‌نمایش سه‌بعدی از زاویه دید خودتان.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#07080d" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="antialiased">
        <Providers>
          <Header />
          <main className="mx-auto w-full max-w-7xl px-4 pb-24 pt-6">{children}</main>
        </Providers>
      </body>
    </html>
  );
}
