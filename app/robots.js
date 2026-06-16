import { getSiteUrl } from "./lib/seo";

export default function robots() {
    return {
        rules: [
            {
                userAgent: "*",
                allow: "/",
                disallow: ["/api/", "/admin", "/*/admin", "/*/gift-card/success", "/*/gift-card/pending", "/*/gift-card/failure"],
            },
        ],
        sitemap: `${getSiteUrl()}/sitemap.xml`,
        host: getSiteUrl(),
    };
}
