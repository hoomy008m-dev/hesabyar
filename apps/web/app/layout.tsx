import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "حساب‌یار | پلتفرم مدیریت کسب‌وکار",
  description: "نسل جدید پلتفرم یکپارچه حسابداری و مدیریت کسب‌وکار حساب‌یار",
  applicationName: "حساب‌یار",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b1018",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="fa" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
