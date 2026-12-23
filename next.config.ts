import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // News Lens share pictures (app/n/[sid]/[file]) read their fonts from lib/lens/fonts when they run.
  outputFileTracingIncludes: {
    "/n/[sid]/[file]": ["./lib/lens/fonts/*.woff"],
    "/n/**": ["./lib/lens/fonts/*.woff"],
  },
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
      {
        // News Lens app (a Vite build in public/lens): same rules as the pothole app.
        source: "/lens/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache" },
          { key: "Service-Worker-Allowed", value: "/lens" },
        ],
      },
      {
        source: "/lens/manifest.webmanifest",
        headers: [{ key: "Content-Type", value: "application/manifest+json" }],
      },
      {
        // The app page itself must never be served stale, or new releases reach phones late.
        source: "/lens",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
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
      // News Lens app (a Vite build in public/lens) answers at /lens; screens live in the #hash.
      { source: "/lens", destination: "/lens/index.html" },
    ];
  },
};

export default nextConfig;