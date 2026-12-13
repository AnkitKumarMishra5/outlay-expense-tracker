import type { MetadataRoute } from "next";
import { PUBLIC_ROUTES, siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  // Stamped at build time, so it changes whenever the site does.
  const lastModified = new Date();
  return PUBLIC_ROUTES.map((route) => ({
    url: `${siteUrl}${route === "/" ? "/" : route}`,
    lastModified,
    changeFrequency: route === "/" ? "weekly" : "yearly",
    priority: route === "/" ? 1 : 0.4,
  }));
}
