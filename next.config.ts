import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // This app is almost entirely per-user (Supabase session via cookies/headers).
  // Keeping Cache Components off restores classic dynamic rendering, so routes
  // that read cookies()/headers() are streamed per-request instead of prerendered.
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
