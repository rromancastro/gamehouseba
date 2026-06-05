import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import SmoothScroll from "./components/SmoothScroll";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "Game House Buenos Aires | Salas de Escape y Juegos Inmersivos",
  description: "Viví la mejor experiencia de escape room en Buenos Aires. En Game House te esperan salas de escape únicas, llenas de desafíos y diversión. ¡Descubrí qué hacer en Buenos Aires con amigos o en familia!",
};

export function generateStaticParams() {
  return [{locale: 'es'}, {locale: 'en'}];
}



export default async function RootLayout({ children, params }) {
  const { locale } = await params;

  let messages;
  try {
    messages = (await import(`../../messages/${locale}.json`)).default;
  } catch (error) {
    notFound();
  }

  return (
    <html lang={locale}>
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <SmoothScroll />
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
