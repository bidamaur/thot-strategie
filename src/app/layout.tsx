import type { Metadata, Viewport } from "next";
import { ReactNode } from "react";
import localFont from "next/font/local";
import { AppExperience } from "@/components/app/app-experience";
import { CheckoutHost } from "@/components/monetization/checkout-host";
import { BoardPrefsBoot } from "@/components/board/board-prefs-boot";
import { BOARD_PREFS_BOOT_SCRIPT } from "@/lib/board-prefs";
import { THEME_BOOT_SCRIPT } from "@/lib/client/theme";
import { ActiveMatchBanner } from "@/components/match/active-match-banner";
import { SiteNav } from "@/components/layout/site-nav";
import "./globals.css";

// Polices auto-hébergées (variables latines, sources Google Fonts sous licence OFL) :
// le build ne dépend plus d'un accès réseau à fonts.googleapis.com.
const manrope = localFont({
  src: "../fonts/manrope-latin.woff2",
  variable: "--font-manrope",
  weight: "200 800",
  style: "normal",
  display: "swap",
});

const playfair = localFont({
  src: "../fonts/playfair-latin.woff2",
  variable: "--font-playfair",
  weight: "400 900",
  style: "normal",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Thot Stratégie | Dames & Échecs en ligne",
    template: "%s · Thot Stratégie",
  },
  description:
    "Jouez aux dames et aux échecs en ligne : parties classées, tournois, Survival, clubs et classements ELO.",
  applicationName: "Thot Stratégie",
  appleWebApp: {
    capable: true,
    title: "Thot",
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#101B2D",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="fr"
      className={`${manrope.variable} ${playfair.variable} h-full antialiased`}
      data-board-theme="wood"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: BOARD_PREFS_BOOT_SCRIPT }} />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Thot" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=1"
        />
      </head>
      <body className="flex min-h-full flex-col pb-16 lg:pb-0">
        <SiteNav />
        {children}
        <ActiveMatchBanner />
        <AppExperience />
        <CheckoutHost />
        <BoardPrefsBoot />
      </body>
    </html>
  );
}
