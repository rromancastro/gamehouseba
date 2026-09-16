import { defaultLocale, getLocalizedPathname, locales } from "./routes";

const fallbackSiteUrl = "https://gamehouseba.com";
const defaultOpenGraphImage = "/og-image.jpg";
const schemaSiteUrl = "https://www.gamehouseba.com";
const firestoreProjectId = "game-house-5c6ee";
const firestoreApiKey = "AIzaSyA49EVmJD7seMVKG1H6NlijnFjHwdrBRj0";

const roomProductConfig = {
    operacionMedellin: {
        path: "/recoleta/operacion-medellin",
        image: "/salas/operacion-medellin/1.avif",
    },
    elOtroLado: {
        path: "/recoleta/el-otro-lado",
        image: "/salas/el-otro-lado/1.avif",
    },
    laGranEstafa: {
        path: "/recoleta/la-gran-estafa",
        image: "/salas/la-gran-estafa/1.avif",
    },
    infiltrados: {
        path: "/recoleta/infiltrados-en-la-casa-blanca",
        image: "/salas/infiltrados/1.avif",
    },
    paranaAirlines: {
        path: "/recoleta/parana-airlines",
        image: "/salas/parana-airlines/1.avif",
    },
    guardian: {
        path: "/recoleta/el-guardian-de-la-noche",
        image: "/salas/guardian/1.avif",
    },
    theBarberShop: {
        path: "/new-york/the-barber-shop",
        image: "/salas/the-barber-shop/1.avif",
    },
};

const trimTrailingSlash = (value) => value.replace(/\/$/, "");

export const getSiteUrl = () => {
    if (process.env.NEXT_PUBLIC_SITE_URL) {
        return trimTrailingSlash(process.env.NEXT_PUBLIC_SITE_URL);
    }

    if (process.env.VERCEL_URL) {
        return `https://${process.env.VERCEL_URL}`;
    }

    return fallbackSiteUrl;
};

export const routePaths = [
    "/",
    "/salas",
    "/faq",
    "/recoleta",
    "/recoleta/operacion-medellin",
    "/recoleta/el-otro-lado",
    "/recoleta/la-gran-estafa",
    "/recoleta/infiltrados-en-la-casa-blanca",
    "/recoleta/parana-airlines",
    "/recoleta/el-guardian-de-la-noche",
    "/new-york",
    "/new-york/the-barber-shop",
    "/reservar",
    "/empresas",
    "/cumpleanios",
    "/gift-card",
    "/politicas-de-privacidad",
];

const noIndexPaths = [
    "/admin",
    "/gift-card/success",
    "/gift-card/pending",
    "/gift-card/failure",
];

const pathForLocale = (pathname, locale) => {
    const localizedPath = getLocalizedPathname(pathname, locale);
    const normalizedPath = localizedPath === "/" ? "" : localizedPath;
    return `/${locale}${normalizedPath}`;
};

export const absoluteUrl = (pathname = "/", locale = defaultLocale) => {
    return `${getSiteUrl()}${pathForLocale(pathname, locale)}`;
};

export const seoConfig = {
    "/faq": {
        es: {
            title: "Preguntas frecuentes sobre salas de escape | Game House",
            description: "Resolvé tus dudas sobre las salas de escape de Game House Buenos Aires: edades, cantidad de jugadores, reservas, pagos y cómo funciona la experiencia.",
        },
        en: {
            title: "Escape Room FAQ | Game House Buenos Aires",
            description: "Find answers to common questions about Game House Buenos Aires escape rooms: ages, group sizes, bookings, payments and what to expect during your game.",
        },
        image: "/logo-colorido.png",
    },
    "/salas": {
        es: {
            title: "Salas de Escape en Buenos Aires | Game House",
            description: "Descubrí nuestras 7 salas de escape en Recoleta y Palermo. Compará temáticas, cantidad de jugadores y duración. Elegí tu experiencia y reservá en Game House.",
        },
        en: {
            title: "Escape Rooms in Buenos Aires | Game House",
            description: "Explore our 7 escape rooms in Recoleta and Palermo, Buenos Aires. Compare themes, group sizes and duration. Choose your experience and book at Game House.",
        },
        image: "/logo-colorido.png",
    },
    "/": {
        es: {
            title: "Escape Room en Buenos Aires | Game House (Recoleta y Palermo)",
            description: "Viví el mejor escape room de Buenos Aires: 7 salas en Recoleta y Palermo, para amigos, cumpleaños y empresas. Reservá tu turno online en minutos.",
        },
        en: {
            title: "Escape Room in Buenos Aires | Game House (Recoleta & Palermo)",
            description: "Experience the best escape rooms in Buenos Aires: 7 immersive rooms in Recoleta and Palermo. Perfect for friends, birthdays and corporate teams.",
        },
        image: "/logo-colorido.png",
    },
    "/recoleta": {
        es: {
            title: "Escape Room en Recoleta, Buenos Aires | 6 Salas – Game House",
            description: "Reservá tu escape room en Recoleta: Paraná Airlines, La Gran Estafa, Operación Medellín y más. 6 salas temáticas desde $27.000. Reservá online.",
        },
        en: {
            title: "Escape Room in Recoleta, Buenos Aires | Game House",
            description: "Book an escape room in Recoleta: Parana Airlines, The Big Heist, Operation Medellin and more. 6 themed rooms from $27,000 ARS. Book online.",
        },
        image: "/recoleta/casa.png",
    },
    "/recoleta/operacion-medellin": {
        es: {
            title: "Operación Medellín | Escape Room en Recoleta – Game House",
            description: "Infiltrate en Operación Medellín: escape room de acción para 2 a 6 jugadores en Recoleta. 60 minutos, dificultad 7,5/10. Reservá tu sala.",
        },
        en: {
            title: "Operacion Medellin | Escape room in Recoleta",
            description: "Play Operacion Medellin at Game House Recoleta, an immersive escape room for teams looking for adrenaline and challenge.",
        },
        image: "/salas/operacion-medellin/1.avif",
    },
    "/recoleta/el-otro-lado": {
        es: {
            title: "El Otro Lado | Escape Room en Recoleta – Game House",
            description: "Cruzá al Otro Lado: escape room inmersivo para 2 a 8 jugadores en Recoleta. Ideal para grupos grandes. 60 min, dificultad 6/10.",
        },
        en: {
            title: "The Other Side | Escape room in Recoleta",
            description: "Step into The Other Side, an immersive escape room in Recoleta with mystery, puzzles and a cinematic setting.",
        },
        image: "/salas/el-otro-lado/1.avif",
    },
    "/recoleta/la-gran-estafa": {
        es: {
            title: "La Gran Estafa | Escape Room en Recoleta – Dificultad 8/10",
            description: "Vas a robar o te van a robar. La Gran Estafa, sala de escape en Recoleta para 3 a 5 jugadores. 60 min, dificultad 8/10. Reservá ahora.",
        },
        en: {
            title: "La Gran Estafa | Escape room in Recoleta",
            description: "Plan La Gran Estafa at Game House Recoleta, an escape room designed for teamwork, puzzles and immersive play.",
        },
        image: "/salas/la-gran-estafa/1.avif",
    },
    "/recoleta/infiltrados-en-la-casa-blanca": {
        es: {
            title: "Infiltrados en la Casa Blanca | Escape Room en Recoleta",
            description: "Misión de espionaje en la Casa Blanca. Escape room para 3 a 6 jugadores en Recoleta, 60 min, dificultad 7/10. Reservá tu turno online.",
        },
        en: {
            title: "Infiltrados en la Casa Blanca | Recoleta escape room",
            description: "Play Infiltrados en la Casa Blanca, a Game House Recoleta escape room for teams that notice every detail.",
        },
        image: "/salas/infiltrados/1.avif",
    },
    "/recoleta/parana-airlines": {
        es: {
            title: "Paraná Airlines | Escape Room en Recoleta – Dificultad 9/10",
            description: "Subite a Paraná Airlines, la sala más desafiante de Game House Recoleta: 3 a 6 jugadores, 60 minutos, dificultad 9/10. Reservá tu turno.",
        },
        en: {
            title: "Parana Airlines | Escape room in Recoleta",
            description: "Board Parana Airlines at Game House Recoleta, an immersive escape room mission for your team.",
        },
        image: "/salas/parana-airlines/1.avif",
    },
    "/recoleta/el-guardian-de-la-noche": {
        es: {
            title: "El Guardián de la Noche | Escape room Recoleta",
            description: "Descubrí El Guardián de la Noche, una sala de escape de Game House Recoleta con misterio, tensión y desafíos.",
        },
        en: {
            title: "The Guardian of the Shadows | Escape Room in Recoleta – Difficulty 8.5/10",
            description: "Face the Guardian of the Shadows: an escape room in Recoleta for 3 to 6 players, 60 minutes, difficulty 8.5/10. Book your experience now.",
        },
        image: "/salas/guardian/1.avif",
    },
    "/new-york": {
        es: {
            title: "Escape Room en Palermo (Sede New York) | Game House",
            description: "Conocé la sede New York de Game House en Palermo: salas de escape inmersivas ambientadas en NY. 60 min de acción. Reservá tu turno.",
        },
        en: {
            title: "Escape Room in Palermo (New York Venue) | Game House",
            description: "Discover the New York venue of Game House in Palermo, Buenos Aires: immersive NY-themed escape rooms. Book your 60-minute adventure.",
        },
        image: "/newyork/header.png",
    },
    "/new-york/the-barber-shop": {
        es: {
            title: "The Barber Shop | Escape Room en Palermo – Game House",
            description: "Un crimen sin resolver en una barbería de Nueva York. Escape room en Palermo para 3 a 8 jugadores, 60 min, dificultad 6/10.",
        },
        en: {
            title: "The Barber Shop | Escape room in Palermo",
            description: "Book The Barber Shop at Game House New York, an immersive escape room experience in Palermo, Buenos Aires.",
        },
        image: "/salas/the-barber-shop/1.avif",
    },
    "/reservar": {
        es: {
            title: "Reservar Escape Room en Buenos Aires | Game House",
            description: "Elegí sede (Recoleta o Palermo), fecha y cantidad de jugadores, y reservá tu escape room en Buenos Aires en menos de 1 minuto.",
        },
        en: {
            title: "Book an escape room | Game House Buenos Aires",
            description: "Check available slots and book your Game House Buenos Aires escape room.",
        },
        image: "/logo-colorido.png",
    },
    "/empresas": {
        es: {
            title: "Team Building y Eventos Corporativos | Game House Buenos Aires",
            description: "Escape rooms para empresas en Buenos Aires: team building, assessment center y eventos a medida. Más de 1000 empresas ya jugaron. Consultá.",
        },
        en: {
            title: "Corporate Team Building & Events | Game House Buenos Aires",
            description: "Escape room team building for companies in Buenos Aires: assessment center, offsites and custom events. Over 1,000 companies have played.",
        },
        image: "/empresas/textura.png",
    },
    "/cumpleanios": {
        es: {
            title: "Cumpleaños en Escape Room Buenos Aires | Game House",
            description: "Festejá un cumpleaños distinto: escape room + salón exclusivo + gastronomía en Buenos Aires. Packs Full, Smart y Play. Consultá disponibilidad.",
        },
        en: {
            title: "Birthday escape rooms | Game House Buenos Aires",
            description: "Celebrate birthdays for kids, teens or adults with escape rooms and immersive games in Buenos Aires.",
        },
        image: "/cumpleanios/1.png",
    },
    "/gift-card": {
        es: {
            title: "Gift Card Escape Room | Regalá una Experiencia – Game House",
            description: "Regalá una experiencia inolvidable: gift cards digitales para jugar escape room en Buenos Aires. Comprá online y usala cuando quieras.",
        },
        en: {
            title: "Escape Room Gift Card | Give an Experience – Game House",
            description: "Give an unforgettable gift: digital gift cards to play escape rooms in Buenos Aires. Buy online, redeem anytime.",
        },
        image: "/gift-card/gift-card.png",
    },
    "/politicas-de-privacidad": {
        es: {
            title: "Política de Privacidad | Game House Buenos Aires",
            description: "Conocé cómo Game House BA recopila, utiliza y protege los datos personales de sus usuarios y clientes.",
        },
        en: {
            title: "Privacy policy | Game House Buenos Aires",
            description: "Learn how Game House BA collects, uses, stores and protects users' personal data.",
        },
        image: "/logo-colorido.png",
    },
};

const getPageConfig = (pathname) => seoConfig[pathname] || seoConfig["/"];

const buildAlternates = (pathname, locale = defaultLocale) => {
    const languages = Object.fromEntries(
        locales.map((locale) => [locale, absoluteUrl(pathname, locale)])
    );

    return {
        canonical: absoluteUrl(pathname, locale),
        languages: {
            ...languages,
            "x-default": absoluteUrl(pathname, defaultLocale),
        },
    };
};

export const getPageMetadata = (pathname, locale = defaultLocale) => {
    const page = getPageConfig(pathname);
    const localized = page[locale] || page[defaultLocale];
    const imageUrl = `${getSiteUrl()}${defaultOpenGraphImage}`;

    return {
        metadataBase: new URL(getSiteUrl()),
        title: localized.title,
        description: localized.description,
        icons: {
            icon: "/favicon.ico",
            shortcut: "/favicon.ico",
            apple: "/logo-llave.png",
        },
        alternates: buildAlternates(pathname, locale),
        openGraph: {
            title: localized.title,
            description: localized.description,
            url: absoluteUrl(pathname, locale),
            siteName: "Game House Buenos Aires",
            locale: locale === "en" ? "en_US" : "es_AR",
            type: "website",
            images: [
                {
                    url: imageUrl,
                    width: 1200,
                    height: 630,
                    alt: localized.title,
                },
            ],
        },
        twitter: {
            card: "summary_large_image",
            title: localized.title,
            description: localized.description,
            images: [imageUrl],
        },
    };
};

export const getNoIndexMetadata = (pathname, locale = defaultLocale) => ({
    ...getPageMetadata(pathname, locale),
    robots: {
        index: false,
        follow: false,
        googleBot: {
            index: false,
            follow: false,
        },
    },
});

export const createGenerateMetadata = (pathname) => {
    return async function generateMetadata({ params }) {
        const resolvedParams = await params;
        return getPageMetadata(pathname, resolvedParams?.locale || defaultLocale);
    };
};

export const createGenerateNoIndexMetadata = (pathname) => {
    return async function generateMetadata({ params }) {
        const resolvedParams = await params;
        return getNoIndexMetadata(pathname, resolvedParams?.locale || defaultLocale);
    };
};

export const getSitemapEntries = () => {
    const now = new Date();

    return routePaths.flatMap((pathname) => {
        return locales.map((locale) => ({
            url: absoluteUrl(pathname, locale),
            lastModified: now,
            changeFrequency: pathname === "/" || pathname === "/reservar" ? "weekly" : "monthly",
            priority: pathname === "/" ? 1 : pathname.includes("/recoleta/") || pathname.includes("/new-york/") ? 0.8 : 0.7,
            alternates: {
                languages: {
                    es: absoluteUrl(pathname, "es"),
                    en: absoluteUrl(pathname, "en"),
                },
            },
        }));
    });
};

export const buildLocalBusinessJsonLd = (locale = defaultLocale) => {
    const language = locale === "en" ? "en-US" : "es-AR";

    return {
        "@context": "https://schema.org",
        "@type": "EntertainmentBusiness",
        "@id": `${getSiteUrl()}/#business`,
        name: "Game House Buenos Aires",
        url: absoluteUrl("/", locale),
        logo: `${getSiteUrl()}/logo-colorido.png`,
        image: `${getSiteUrl()}${defaultOpenGraphImage}`,
        telephone: "+54 9 11 6499-0581",
        sameAs: ["https://www.instagram.com/gamehouseba/"],
        areaServed: {
            "@type": "City",
            name: "Buenos Aires",
        },
        address: {
            "@type": "PostalAddress",
            addressLocality: "Buenos Aires",
            addressCountry: "AR",
        },
        availableLanguage: [language, locale === "en" ? "es-AR" : "en-US"],
        priceRange: "$$",
    };
};

export const buildOrganizationJsonLd = () => ({
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": "https://www.gamehouseba.com/#organization",
    name: "Game House Buenos Aires",
    url: "https://www.gamehouseba.com/",
    logo: "https://www.gamehouseba.com/logo.png",
    email: "hola@gamehouseba.com",
    telephone: "+54-9-11-6499-0581",
    address: [
        {
            "@type": "PostalAddress",
            streetAddress: "Paraná 1022",
            addressLocality: "Buenos Aires",
            addressRegion: "CABA",
            postalCode: "C1018",
            addressCountry: "AR",
        },
        {
            "@type": "PostalAddress",
            streetAddress: "Av. Santa Fe 4569",
            addressLocality: "Buenos Aires",
            addressRegion: "CABA",
            addressCountry: "AR",
        },
    ],
    sameAs: [
        "https://www.instagram.com/gamehouseba/",
        "https://www.facebook.com/gamehouseba/",
        "https://www.youtube.com/@gamehouseba",
    ],
    aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: 4.8,
        reviewCount: 3200,
        bestRating: 5,
        worstRating: 1,
    },
    contactPoint: {
        "@type": "ContactPoint",
        telephone: "+54-9-11-6499-0581",
        contactType: "customer service",
        areaServed: "AR",
        availableLanguage: ["Spanish", "English"],
    },
});

const buildFaqAnswer = (item) => {
    return [
        item.answer,
        item.answerLine1,
        item.answerLine2,
        item.answerLine3,
        item.important ? `${item.important.bold} ${item.important.text}` : null,
    ]
        .filter(Boolean)
        .join(" ");
};

export const buildFaqPageJsonLd = (items = []) => ({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items
        .filter((item) => item.question && buildFaqAnswer(item))
        .map((item) => ({
            "@type": "Question",
            name: item.question,
            acceptedAnswer: {
                "@type": "Answer",
                text: buildFaqAnswer(item),
            },
        })),
});

const schemaAbsoluteUrl = (pathname = "/", locale = defaultLocale) => {
    const localizedPath = getLocalizedPathname(pathname, locale);
    const normalizedPath = localizedPath === "/" ? "" : localizedPath;
    return `${schemaSiteUrl}/${locale}${normalizedPath}`;
};

export const buildBreadcrumbListJsonLd = (locale = defaultLocale, items = []) => {
    const homeName = locale === "en" ? "Home" : "Inicio";
    const breadcrumbs = [
        {
            name: homeName,
            path: "/",
        },
        ...items,
    ];

    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: breadcrumbs.map((item, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: item.name,
            item: schemaAbsoluteUrl(item.path, locale),
        })),
    };
};

const getPriceAmount = (value = "") => {
    const digits = value.toString().replace(/[^\d]/g, "");
    return Number(digits) || 0;
};

const normalizePriceItems = (items = []) => {
    return items
        .map((item) => ({
            players: getPriceAmount(item.cantidad || item.players),
            price: getPriceAmount(item.precio || item.price),
        }))
        .filter((item) => item.players && item.price);
};

const getOfferFromPrices = (items, url) => {
    const prices = normalizePriceItems(items);

    if (!prices.length) return null;

    const priceValues = prices.map((item) => item.price);

    return {
        "@type": "AggregateOffer",
        priceCurrency: "ARS",
        lowPrice: Math.min(...priceValues),
        highPrice: Math.max(...priceValues),
        offerCount: prices.length,
        availability: "https://schema.org/InStock",
        url,
    };
};

const getFirestoreValue = (field) => {
    if (!field) return "";

    if ("stringValue" in field) return field.stringValue;
    if ("integerValue" in field) return field.integerValue;
    if ("doubleValue" in field) return field.doubleValue;

    return "";
};

const fetchFirestorePrices = async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);

    try {
        const response = await fetch(
            `https://firestore.googleapis.com/v1/projects/${firestoreProjectId}/databases/(default)/documents/precios?key=${firestoreApiKey}`,
            {
                signal: controller.signal,
                next: {
                    revalidate: 300,
                },
            }
        );

        if (!response.ok) return [];

        const data = await response.json();

        return (data.documents || []).map((document) => ({
            cantidad: getFirestoreValue(document.fields?.cantidad),
            precio: getFirestoreValue(document.fields?.precio),
        }));
    } catch {
        return [];
    } finally {
        clearTimeout(timeout);
    }
};

const getRoomOfferJsonLd = async (url, fallbackPrices = []) => {
    const firestorePrices = await fetchFirestorePrices();
    return getOfferFromPrices(firestorePrices, url) || getOfferFromPrices(fallbackPrices, url);
};

const normalizeRoomName = (value = "") => {
    return value.replace(/\s+/g, " ").trim();
};

export const buildRoomProductJsonLd = async ({
    locale = defaultLocale,
    roomKey,
    room,
    roomList = [],
    fallbackPrices = [],
}) => {
    const config = roomProductConfig[roomKey];

    if (!config || !room) return null;

    const listItem = roomList.find((item) => item.key === roomKey);
    const name = normalizeRoomName(listItem?.name || room.title);
    const url = schemaAbsoluteUrl(config.path, locale);
    const difficulty = room.difficulty?.bold || room.difficulty?.score || listItem?.difficulty;
    const duration = listItem?.time || "60 min";

    const product = {
        "@context": "https://schema.org",
        "@type": "Product",
        name: `${name} - ${locale === "en" ? "Escape Room" : "Sala de Escape"}`,
        description: room.description,
        image: `${schemaSiteUrl}${config.image}`,
        url,
        brand: {
            "@type": "Brand",
            name: "Game House Buenos Aires",
        },
        additionalProperty: [
            {
                "@type": "PropertyValue",
                name: locale === "en" ? "Difficulty" : "Dificultad",
                value: difficulty,
            },
            {
                "@type": "PropertyValue",
                name: locale === "en" ? "Duration" : "Duración",
                value: duration,
            },
            {
                "@type": "PropertyValue",
                name: locale === "en" ? "Players" : "Jugadores",
                value: room.players,
            },
            {
                "@type": "PropertyValue",
                name: locale === "en" ? "Available language" : "Idioma disponible",
                value: locale === "en" ? "Spanish, English" : "Español, Inglés",
            },
        ].filter((item) => item.value),
    };

    const offers = await getRoomOfferJsonLd(url, fallbackPrices);

    if (offers) {
        product.offers = offers;
    }

    return product;
};

export const buildRecoletaLocalBusinessJsonLd = () => ({
    "@context": "https://schema.org",
    "@type": "EntertainmentBusiness",
    "@id": "https://www.gamehouseba.com/#recoleta",
    name: "Game House Buenos Aires - Recoleta",
    image: "https://www.gamehouseba.com/og-image.jpg",
    url: "https://www.gamehouseba.com/es/recoleta",
    telephone: "+54-9-11-6499-0581",
    email: "hola@gamehouseba.com",
    priceRange: "$$",
    address: {
        "@type": "PostalAddress",
        streetAddress: "Parana 1022",
        addressLocality: "Buenos Aires",
        addressRegion: "CABA",
        postalCode: "C1018",
        addressCountry: "AR",
    },
    geo: {
        "@type": "GeoCoordinates",
        latitude: -34.59664310388527,
        longitude: -58.38856717301269,
    },
    hasMap: "https://www.google.com/maps/place/GAME+HOUSE+-+Escape+Room+en+Recoleta/@-34.5968374,-58.3885028,17z/data=!3m1!4b1!4m6!3m5!1s0x95bccab929916cf3:0xa9a49a892eea7257!8m2!3d-34.5968374!4d-58.3885028!16s%2Fg%2F11gh35swrn?entry=ttu&g_ep=EgoyMDI2MDYyOS4wIKXMDSoASAFQAw%3D%3D",
    openingHoursSpecification: [
        {
            "@type": "OpeningHoursSpecification",
            dayOfWeek: [
                "Monday",
                "Tuesday",
                "Wednesday",
                "Thursday",
                "Friday",
                "Saturday",
                "Sunday",
            ],
            opens: "16:00",
            closes: "23:00",
        },
    ],
    sameAs: [
        "https://www.instagram.com/gamehouseba/",
        "https://www.facebook.com/gamehouseba/",
    ],
    aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: 4.8,
        reviewCount: 3342,
    },
});

export const buildPalermoLocalBusinessJsonLd = () => ({
    "@context": "https://schema.org",
    "@type": "EntertainmentBusiness",
    "@id": "https://www.gamehouseba.com/#palermo",
    name: "Game House Buenos Aires - Palermo",
    image: "https://www.gamehouseba.com/home/thirdSection/bg.png",
    url: "https://www.gamehouseba.com/es/new-york",
    telephone: "011 2463-516",
    priceRange: "$$",
    address: {
        "@type": "PostalAddress",
        streetAddress: "Av. Santa Fe 4569",
        addressLocality: "Buenos Aires",
        addressRegion: "CABA",
        postalCode: "C1018",
        addressCountry: "AR",
    },
    geo: {
        "@type": "GeoCoordinates",
        latitude: -34.57841036268023,
        longitude: -58.42475890000001,
    },
    hasMap: "https://www.google.com/maps/place/GAME+HOUSE+-+Escape+Room+en+Palermo/@-34.5785517,-58.4247589,17z/data=!3m1!4b1!4m6!3m5!1s0x95bcb5b028db021d:0x31980b684e676007!8m2!3d-34.5785517!4d-58.4247589!16s%2Fg%2F11z8jlnjtf?entry=ttu&g_ep=EgoyMDI2MDYyOS4wIKXMDSoASAFQAw%3D%3D",
    openingHoursSpecification: [
        {
            "@type": "OpeningHoursSpecification",
            dayOfWeek: [
                "Monday",
                "Tuesday",
                "Wednesday",
                "Thursday",
                "Friday",
                "Saturday",
                "Sunday",
            ],
            opens: "16:00",
            closes: "23:00",
        },
    ],
});

export { defaultLocale, locales, noIndexPaths };
