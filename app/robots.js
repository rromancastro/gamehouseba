import { getSiteUrl } from "./lib/seo";
import { isSiteNoIndex } from './lib/siteIndexing.mjs';

export default function robots() {
    return {
        rules: [
            {
                userAgent: "*",
                allow: "/",
                disallow: ["/api/", "/admin", "/*/admin", "/*/gift-card/success", "/*/gift-card/pending", "/*/gift-card/failure"],
            },
        ],
        // Crawlers must be able to read noindex in the HTTP header/meta tag.
        // Do not advertise the trial deployment's sitemap.
        ...(isSiteNoIndex() ? {} : { sitemap: `${getSiteUrl()}/sitemap.xml`, host: getSiteUrl() }),
    };
}
