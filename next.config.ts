import type { NextConfig } from "next";

// Next.js only renders the UI. Every /api/* request is handled by Express (server/index.ts),
// so there are no Next API routes and no rewrites needed — both run on the same port.
const nextConfig: NextConfig = {
  reactStrictMode: true,
  eslint: { ignoreDuringBuilds: true },
  // The floating dev badge overlaps the sidebar user block; build/runtime errors still show as overlays.
  devIndicators: false,
};

export default nextConfig;
