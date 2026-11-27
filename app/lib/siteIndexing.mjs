export const isSiteNoIndex = (environment = process.env) => environment.SITE_NOINDEX === 'true';

export function getSiteIndexingMetadata(environment = process.env) {
    return isSiteNoIndex(environment) ? {
        robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
    } : {};
}

export function getSiteIndexingHeaders(environment = process.env) {
    return isSiteNoIndex(environment) ? [{
        source: '/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
    }] : [];
}
