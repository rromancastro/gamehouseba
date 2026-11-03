import "./sass/styles.scss";
import SmoothScroll from "./components/SmoothScroll";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import Script from "next/script";
import { buildLocalBusinessJsonLd, buildOrganizationJsonLd, getPageMetadata } from "../lib/seo";
import { getLocaleMessages, supportedLocales } from "../lib/localeMessages";
import { PopUpEditable } from "./components/PopUpEditable";

const locales = supportedLocales;

export function generateStaticParams() {
  return [{ locale: "es" }, { locale: "en" }];
}

export async function generateMetadata({ params }) {
  const { locale } = await params;

  if (!locales.includes(locale)) {
    return {};
  }

  return getPageMetadata("/", locale);
}

export default async function RootLayout({ children, params }) {
  const { locale } = await params;

  if (!locales.includes(locale)) {
    notFound();
  }

  const messages = getLocaleMessages(locale);

  return (
    <html lang={locale}>
      <head>
        <link rel="preload" href="/fonts/Roboto.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/VastagoGrotesk-Heavy.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <Script id="google-tag-manager" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-T4LTBQDC');`}
        </Script>
      </head>
      <body>
        <noscript>
          <iframe
            src="https://www.googletagmanager.com/ns.html?id=GTM-T4LTBQDC"
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
          />
        </noscript>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(buildLocalBusinessJsonLd(locale)),
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(buildOrganizationJsonLd()),
          }}
        />
        <NextIntlClientProvider locale={locale} messages={messages}>
          <SmoothScroll />
          {children}
          <PopUpEditable />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
