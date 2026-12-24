import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  // Lets a phone on the same Wi-Fi use the development server. No effect in production.
  allowedDevOrigins: ["192.168.*.*"],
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
