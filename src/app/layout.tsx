import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "@/styles/theme.css";
import { Providers } from "./providers";
import {
  getPlatformSettings,
  platformSettingsDefaults,
} from "@/lib/platform-settings";

const inter = Inter({ subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPlatformSettings();
  const companyName =
    settings.platformName || platformSettingsDefaults.platformName;

  return {
    title: `${companyName} - Inventory Management System`,
    description: "Professional inventory management system",
    icons: {
      icon: "/favicon.ico",
    },
  };
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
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
