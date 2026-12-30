import type { Metadata, Viewport } from "next";
import { readSiteSettings } from "@/lib/site-settings";
import ScrollToTopButton from "@/components/ScrollToTopButton";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#2563eb",
};

export async function generateMetadata(): Promise<Metadata> {
  const settings = await readSiteSettings();
  return {
    title: `${settings.siteName} — ${settings.siteSubtitle}`,
    description:
      "Hệ thống quét mã QR điểm danh học giáo lý, nhập điểm bài học và tra cứu lịch đi lễ dành cho phụ huynh.",
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className="min-h-[100dvh] overflow-x-hidden bg-slate-50 text-slate-900 antialiased">
        {children}
        <ScrollToTopButton />
      </body>
    </html>
  );
}
