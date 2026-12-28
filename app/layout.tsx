import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Toaster } from "sonner";
import Script from "next/script";
import QueryProvider from "@/lib/providers/query-provider";
import { MotionProvider } from "@/lib/providers/motion-provider";
import { getAppUrl } from "@/lib/app-url";
import "./globals.css";

// ─── Font ─────────────────────────────────────────────────────
// Self-host the four weights used by the UI. Builds no longer depend on
// Google Fonts being reachable, and the font is served from this app.
const inter = localFont({
  src: [
    { path: "../node_modules/@fontsource/inter/files/inter-latin-400-normal.woff2", weight: "400" },
    { path: "../node_modules/@fontsource/inter/files/inter-latin-500-normal.woff2", weight: "500" },
    { path: "../node_modules/@fontsource/inter/files/inter-latin-600-normal.woff2", weight: "600" },
    { path: "../node_modules/@fontsource/inter/files/inter-latin-700-normal.woff2", weight: "700" },
  ],
  variable: "--font-sans",
  display: "swap",
});

// ─── Metadata ─────────────────────────────────────────────────

export const metadata: Metadata = {
  metadataBase: new URL(getAppUrl()),
  title: {
    default: "Routemaster — Rebooking & Route Planning for Mobile Groomers",
    template: "%s | Routemaster",
  },
  description:
    "See which clients are due for their next groom, keep repeat appointments on your schedule, and plan the shortest drive between them.",
  keywords: [
    "mobile dog grooming software",
    "mobile grooming route planner",
    "grooming client rebooking",
    "route optimization",
    "pool cleaning route",
    "auto detailing scheduling",
    "service route planner",
    "mobile service business software",
    "client SMS notifications",
  ],
  authors: [{ name: "Routemaster" }],
  creator: "Routemaster",
  openGraph: {
    type: "website",
    locale: "en_US",
    description:
      "Rebooking suggestions, repeat appointments and route planning for mobile pet groomers.",
    url: getAppUrl(),
    siteName: "Routemaster",
    title: "Routemaster — Rebooking & Route Planning for Mobile Groomers",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Routemaster — Rebooking & Route Planning for Mobile Groomers",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Routemaster — Rebooking & Route Planning for Mobile Groomers",
    description:
      "Rebooking suggestions, repeat appointments and route planning for mobile pet groomers.",
    images: ["/og-image.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  // Name and status bar when added to an iPhone home screen (app/manifest.ts
  // covers Android; app/apple-icon.png is the iPhone icon).
  appleWebApp: {
    capable: true,
    title: "Routemaster",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

// ─── Root Layout ──────────────────────────────────────────────

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning className={inter.variable}>
      <head>
        {/* Queue goals tracked before the analytics script finishes loading. */}
        <Script id="datafast-queue" strategy="beforeInteractive">
          {`window.datafast = window.datafast || function () { window.datafast.q = window.datafast.q || []; window.datafast.q.push(arguments); };`}
        </Script>
        <Script
          data-website-id="dfid_gbh4MDhaT6Q49gmoVP1kA"
          data-domain="routemaster.vishallkumar.com"
          src="https://datafa.st/js/script.js"
          strategy="afterInteractive"
        />
      </head>

      <body className={`antialiased ${inter.className}`}>
        <QueryProvider>
          <MotionProvider>{children}</MotionProvider>
          <Toaster
            position="top-right"
            richColors
            closeButton
            duration={4000}
          />
        </QueryProvider>
      </body>
    </html>
  );
}
