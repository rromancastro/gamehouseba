import createNextIntlPlugin from "next-intl/plugin";
import { getSiteIndexingHeaders } from './app/lib/siteIndexing.mjs';

const withNextIntl = createNextIntlPlugin("./i18n/request.js");

const translatedEnglishRoutes = [
  { internalPath: "/precios", localizedPath: "/prices" },
  { internalPath: "/reservar/datos", localizedPath: "/book/details" },
  { internalPath: "/reservar/completada", localizedPath: "/book/completed" },
  {
    internalPath: "/salas",
    localizedPath: "/escape-rooms",
  },
  {
    internalPath: "/recoleta/operacion-medellin",
    localizedPath: "/recoleta/operation-medellin",
  },
  {
    internalPath: "/recoleta/el-otro-lado",
    localizedPath: "/recoleta/the-other-side",
  },
  {
    internalPath: "/recoleta/la-gran-estafa",
    localizedPath: "/recoleta/the-big-heist",
  },
  {
    internalPath: "/recoleta/infiltrados-en-la-casa-blanca",
    localizedPath: "/recoleta/white-house-infiltration",
  },
  {
    internalPath: "/recoleta/el-guardian-de-la-noche",
    localizedPath: "/recoleta/the-guardian-of-the-shadows",
  },
  {
    internalPath: "/reservar",
    localizedPath: "/book",
  },
  {
    internalPath: "/empresas",
    localizedPath: "/corporate-events",
  },
  {
    internalPath: "/cumpleanios",
    localizedPath: "/birthdays",
  },
  {
    internalPath: "/politicas-de-privacidad",
    localizedPath: "/privacy-policy",
  },
];

const legacyRedirects = [
  {
    source: "/parana-airlines",
    destination: "/es/recoleta/parana-airlines",
  },
  {
    source: "/parana-air",
    destination: "/es/recoleta/parana-airlines",
  },
  {
    source: "/operacion-medellin",
    destination: "/es/recoleta/operacion-medellin",
  },
  {
    source: "/el-otro-lado",
    destination: "/es/recoleta/el-otro-lado",
  },
  {
    source: "/la-gran-estafa",
    destination: "/es/recoleta/la-gran-estafa",
  },
  {
    source: "/infiltrados",
    destination: "/es/recoleta/infiltrados-en-la-casa-blanca",
  },
  {
    source: "/el-guardian-de-la-noche",
    destination: "/es/recoleta/el-guardian-de-la-noche",
  },
  {
    source: "/la-estafa",
    destination: "/es/recoleta/la-gran-estafa",
  },
  {
    source: "/el-narco-mas-buscado",
    destination: "/es/recoleta/operacion-medellin",
  },
  {
    source: "/cumples",
    destination: "/es/cumpleanios",
  },
  {
    source: "/ ",
    destination: "/es",
  },
  {
    source: "/info",
    destination: "/es",
  },
  {
    source: "/eventos",
    destination: "/es/empresas",
  },
  {
    source: "/hall-escape",
    destination: "/es/empresas",
  },
  {
    source: "/streaming",
    destination: "/es/empresas",
  },
  {
    source: "/reserva",
    destination: "/es/reservar",
  },
  {
    source: "/reservar",
    destination: "/es/reservar",
  },
  {
    source: "/reservas",
    destination: "/es/reservar",
  },
  {
    source: "/escapateconextranos",
    destination: "/es",
  },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Build a new release without replacing the files served by the live process.
  distDir: process.env.NEXT_BUILD_DIRECTORY || '.next',
  experimental: {
    // Deliver route CSS with the HTML to avoid render-blocking stylesheet requests.
    inlineCss: true,
    ...(process.env.NEXT_LOW_MEMORY_BUILD === 'true' ? {
      cpus: 1,
      webpackBuildWorker: true,
      webpackMemoryOptimizations: true,
    } : {}),
  },
  async headers() {
    return getSiteIndexingHeaders();
  },
  async redirects() {
    return [
      {
        source: "/new-york/:path*",
        destination: "/palermo/:path*",
        permanent: true,
      },
      {
        source: "/:locale(es|en)/new-york/:path*",
        destination: "/:locale/palermo/:path*",
        permanent: true,
      },
      ...legacyRedirects.map(({ source, destination }) => ({
        source,
        destination,
        permanent: true,
      })),
      ...translatedEnglishRoutes.map(({ internalPath, localizedPath }) => ({
        source: `/en${internalPath}`,
        destination: `/en${localizedPath}`,
        permanent: true,
      })),
      {
        source: "/:locale/salas/recoleta/:path*",
        destination: "/:locale/recoleta/:path*",
        permanent: true,
      },
      {
        source: "/:locale/salas/new-york/:path*",
        destination: "/:locale/palermo/:path*",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: translatedEnglishRoutes.map(({ internalPath, localizedPath }) => ({
        source: `/en${localizedPath}`,
        destination: `/en${internalPath}`,
      })),
    };
  },
  images: {
    formats: ["image/webp"],
  },
};

export default withNextIntl(nextConfig);
