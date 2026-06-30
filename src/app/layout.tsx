import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "@/styles/theme.css";
import { Providers } from "./providers";
import { getPlatformSettings } from "@/lib/platform-settings";

const inter = Inter({ subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPlatformSettings();
  const companyName = settings.platformName || "Reneset Management System";

  return {
    title: `${companyName} - Inventory Management System`,
    description: "Professional inventory management system",
    icons: {
      icon: "/favicon.ico",
    },
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const settings = await getPlatformSettings();
  const fontPercent = 90;

  return (
    <html
      lang="en"
      suppressHydrationWarning
      style={{ fontSize: `${fontPercent}%` }}
    >
      <body className={inter.className}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

