import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        // The service worker must never be served stale, or app updates stall.
        source: "/pothole/sw.js",
        // Service-Worker-Allowed lets the worker control /pothole itself, which
        // sits one level above the script's own folder.
        headers: [
          { key: "Cache-Control", value: "no-cache" },
          { key: "Service-Worker-Allowed", value: "/pothole" },
        ],
      },
      {
        source: "/pothole/manifest.webmanifest",
        headers: [{ key: "Content-Type", value: "application/manifest+json" }],
      },
    ];
  },
  async rewrites() {
    return [
      // News Lens (a static page in public/news) answers at /news and /news/
      { source: "/news", destination: "/news/index.html" },
      { source: "/news/", destination: "/news/index.html" },
      // Pothole detector PWA (a Vite build in public/pothole) answers at /pothole.
      // Next redirects /pothole/ to /pothole, so the app is scoped without the slash.
      { source: "/pothole", destination: "/pothole/index.html" },
    ];
  },
};

export default nextConfig;