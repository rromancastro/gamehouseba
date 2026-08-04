import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.js");

const translatedEnglishRoutes = [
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

/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [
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
        destination: "/:locale/new-york/:path*",
        permanent: true,
      },
      {
        source: "/:locale/salas",
        destination: "/:locale/recoleta",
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
    unoptimized: true,
  },
};

export default withNextIntl(nextConfig);
