import type { MetadataRoute } from "next";

const SITE = "https://www.qualiteknik.site";

const PAGES: { path: string; priority: number }[] = [
  { path: "", priority: 1 },
  { path: "/services", priority: 0.8 },
  { path: "/work", priority: 0.8 },
  { path: "/work/pothole-detector", priority: 0.7 },
  { path: "/work/pothole-detector/privacy", priority: 0.3 },
  { path: "/about", priority: 0.6 },
  { path: "/contact", priority: 0.6 },
  { path: "/news", priority: 0.5 },
  { path: "/privacy", priority: 0.3 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map(({ path, priority }) => ({
    url: `${SITE}${path}`,
    priority,
  }));
}
