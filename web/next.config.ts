import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Exact addresses, because a pattern like 192.168.*.* also matches 192.168.evil.com.
const ownAddresses = Object.values(networkInterfaces())
  .flatMap((addresses) => addresses ?? [])
  .filter((address) => address.family === "IPv4" && !address.internal)
  .map((address) => address.address);

const nextConfig: NextConfig = {
  // Lets a phone on the same Wi-Fi use the development server. No effect in production.
  allowedDevOrigins: ownAddresses,
  // The badge would cover the first tab of the admin panel.
  devIndicators: false,
  // Next.js cuts forwarded requests off at 10 MB by default. The API allows 15 MB photos.
  experimental: { proxyClientMaxBodySize: "17mb" },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The browser only talks to this app. Fixed at build time, so API_URL must be set for the build.
  rewrites: async () => [
    {
      source: "/api/:path*",
      destination: `${process.env.API_URL ?? "http://127.0.0.1:8000"}/api/:path*`,
    },
  ],
};

export default createNextIntlPlugin()(nextConfig);
