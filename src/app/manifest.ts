import type { MetadataRoute } from "next";
import { brand } from "@/lib/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${brand.name} | ${brand.tagline}`,
    short_name: brand.shortName,
    description: "Automated crypto-mining bots. Earn a fixed daily return at 9PM (21:00 EAT), paid out via mobile money.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: "#011B2F",
    theme_color: "#011B2F",
    lang: "en-UG",
    categories: ["finance", "productivity"],
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Deposit", url: "/deposit", icons: [{ src: "/brand/icon-192.png", sizes: "192x192" }] },
      { name: "Withdraw", url: "/withdraw", icons: [{ src: "/brand/icon-192.png", sizes: "192x192" }] },
      { name: "Products", url: "/products", icons: [{ src: "/brand/icon-192.png", sizes: "192x192" }] },
      { name: "Invite", url: "/invite", icons: [{ src: "/brand/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
