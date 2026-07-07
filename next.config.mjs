import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.js");

/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [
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
  images: {
    unoptimized: true,
  },
};

export default withNextIntl(nextConfig);
