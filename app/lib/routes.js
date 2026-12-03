export const locales = ["es", "en"];
export const defaultLocale = "es";

export const localizedPathnames = {
    "/precios": { es: "/precios", en: "/prices" },
    "/faq": {
        es: "/faq",
        en: "/faq",
    },
    "/salas": {
        es: "/salas",
        en: "/escape-rooms",
    },
    "/": {
        es: "/",
        en: "/",
    },
    "/recoleta": {
        es: "/recoleta",
        en: "/recoleta",
    },
    "/recoleta/operacion-medellin": {
        es: "/recoleta/operacion-medellin",
        en: "/recoleta/operation-medellin",
    },
    "/recoleta/el-otro-lado": {
        es: "/recoleta/el-otro-lado",
        en: "/recoleta/the-other-side",
    },
    "/recoleta/la-gran-estafa": {
        es: "/recoleta/la-gran-estafa",
        en: "/recoleta/the-big-heist",
    },
    "/recoleta/infiltrados-en-la-casa-blanca": {
        es: "/recoleta/infiltrados-en-la-casa-blanca",
        en: "/recoleta/white-house-infiltration",
    },
    "/recoleta/parana-airlines": {
        es: "/recoleta/parana-airlines",
        en: "/recoleta/parana-airlines",
    },
    "/recoleta/el-guardian-de-la-noche": {
        es: "/recoleta/el-guardian-de-la-noche",
        en: "/recoleta/the-guardian-of-the-shadows",
    },
    "/palermo": {
        es: "/palermo",
        en: "/palermo",
    },
    "/palermo/the-barber-shop": {
        es: "/palermo/the-barber-shop",
        en: "/palermo/the-barber-shop",
    },
    "/reservar": {
        es: "/reservar",
        en: "/book",
    },
    "/reservar/datos": { es: "/reservar/datos", en: "/book/details" },
    "/reservar/completada": { es: "/reservar/completada", en: "/book/completed" },
    "/empresas": {
        es: "/empresas",
        en: "/corporate-events",
    },
    "/cumpleanios": {
        es: "/cumpleanios",
        en: "/birthdays",
    },
    "/gift-card": {
        es: "/gift-card",
        en: "/gift-card",
    },
    "/gift-card/success": {
        es: "/gift-card/success",
        en: "/gift-card/success",
    },
    "/gift-card/pending": {
        es: "/gift-card/pending",
        en: "/gift-card/pending",
    },
    "/gift-card/failure": {
        es: "/gift-card/failure",
        en: "/gift-card/failure",
    },
    "/politicas-de-privacidad": {
        es: "/politicas-de-privacidad",
        en: "/privacy-policy",
    },
};

const trimTrailingSlash = (value) => value === "/" ? "/" : value.replace(/\/$/, "");

const splitPath = (href = "/") => {
    const value = `${href}`;
    const hashIndex = value.indexOf("#");
    const queryIndex = value.indexOf("?");
    const suffixIndex = [hashIndex, queryIndex].filter((index) => index >= 0).sort((a, b) => a - b)[0];

    if (suffixIndex === undefined) {
        return {
            pathname: trimTrailingSlash(value || "/"),
            suffix: "",
        };
    }

    return {
        pathname: trimTrailingSlash(value.slice(0, suffixIndex) || "/"),
        suffix: value.slice(suffixIndex),
    };
};

export const getLocalizedPathname = (pathname = "/", locale = defaultLocale) => {
    const normalizedPath = trimTrailingSlash(pathname || "/");
    return localizedPathnames[normalizedPath]?.[locale] || normalizedPath;
};

export const localizeHref = (href = "/", locale = defaultLocale) => {
    const { pathname, suffix } = splitPath(href);
    const localizedPath = getLocalizedPathname(pathname, locale);
    return `/${locale}${localizedPath === "/" ? "" : localizedPath}${suffix}`;
};

export const getInternalPathname = (pathname = "/", locale = defaultLocale) => {
    const normalizedPath = trimTrailingSlash(pathname || "/");

    for (const [internalPath, localizedPaths] of Object.entries(localizedPathnames)) {
        if (localizedPaths[locale] === normalizedPath) {
            return internalPath;
        }
    }

    return normalizedPath;
};

export const switchLocaleHref = (currentPathname = "/", currentLocale = defaultLocale, nextLocale = defaultLocale) => {
    const withoutLocale = currentPathname.replace(/^\/(es|en)(?=\/|$)/, "") || "/";
    const internalPath = getInternalPathname(withoutLocale, currentLocale);
    return localizeHref(internalPath, nextLocale);
};

export const getLocalizedPathEntries = () => {
    return Object.entries(localizedPathnames).flatMap(([internalPath, localizedPaths]) => {
        return locales.map((locale) => ({
            internalPath,
            locale,
            localizedPath: localizedPaths[locale],
        }));
    });
};
