import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "@/styles/theme.css";
import { Providers } from "./providers";
import {
  getPlatformSettings,
  platformSettingsDefaults,
} from "@/lib/platform-settings";
import { SYSTEM_NAME } from "@/lib/branding";
import { loadClientBootstrap } from "@/lib/client-bootstrap";

const inter = Inter({ subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPlatformSettings();
  const companyName =
    settings.platformName || platformSettingsDefaults.platformName || SYSTEM_NAME;

  return {
    title: companyName,
    description: `${SYSTEM_NAME} — professional inventory management`,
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
  const bootstrap = await loadClientBootstrap();

  return (
    <html
      lang="en"
      suppressHydrationWarning
      style={{ fontSize: `${bootstrap.appearance.uiFontScale}%` }}
    >
      <body className={inter.className}>
        <Providers
          initialSettings={bootstrap.settings}
          initialAppearance={bootstrap.appearance}
        >
          {children}
        </Providers>
      </body>
    </html>
  );
}
