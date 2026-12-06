import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin/", "/seller/", "/api/", "/auth/", "/marketplace/unsubscribe"],
      },
    ],
    sitemap: ["https://themelon.app/sitemap.xml", "https://themelon.app/marketplace/sitemap.xml"],
    host: "https://themelon.app",
  };
}
