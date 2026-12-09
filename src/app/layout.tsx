import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Nunito } from "next/font/google";
import { brand } from "@/lib/brand";
import { RegisterSW } from "@/components/pwa/RegisterSW";
import "./globals.css";

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://zenqonix.vercel.app"),
  title: `${brand.name} | ${brand.tagline}`,
  description:
    "Automated crypto-mining and trading. Activate a product, earn a fixed daily return at 9PM (21:00 EAT), deposit and withdraw automatically via mobile money, and invite to earn commission.",
  applicationName: brand.name,
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: brand.name,
  },
  icons: {
    icon: "/brand/logo.jpg",
    apple: "/brand/icon-192.png",
  },
  openGraph: {
    title: `${brand.name} | ${brand.tagline}`,
    description: "Trade smarter with automated bots. Fixed daily returns, instant mobile-money deposits and withdrawals.",
    url: "https://zenqonix.vercel.app",
    siteName: brand.name,
    locale: "en_UG",
    type: "website",
    images: [{ url: "/brand/logo.jpg", width: 1200, height: 630, alt: brand.name }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${brand.name} | ${brand.tagline}`,
    description: "Trade smarter with automated bots. Fixed daily returns at 9PM (21:00 EAT).",
    images: ["/brand/logo.jpg"],
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  themeColor: "#011b2f",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

// Set the persisted theme before paint to avoid a flash. Dark is the default.
// Reads the zenqonix_theme key, falling back to the legacy zeqonix_theme one.
const THEME_BOOTSTRAP = `(function(){try{var t=localStorage.getItem('zenqonix_theme')||localStorage.getItem('zeqonix_theme')||'dark';document.documentElement.setAttribute('data-theme',t);}catch(e){document.documentElement.setAttribute('data-theme','dark');}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${nunito.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <RegisterSW />
        {children}
      </body>
    </html>
  );
}
