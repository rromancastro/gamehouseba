import { Navbar } from "../components/Navbar";
import { SiteFaq } from "../components/SiteFaq";
import styles from "../components/siteFaq.module.scss";
import { createGenerateMetadata } from "@/app/lib/seo";

export const generateMetadata = createGenerateMetadata("/faq");

export default async function FAQPage({ params }) {
    const { locale } = await params;
    const english = locale === "en";
    return <>
        <Navbar />
        <main id="main-content" tabIndex={-1}>
            <header className={styles.header}>
                <h1>{english ? "Frequently asked questions about Game House escape rooms" : "Preguntas frecuentes sobre las salas de escape de Game House"}</h1>
                <p>{english ? "Everything you need to know before booking your escape room in Buenos Aires." : "Todo lo que necesitás saber antes de reservar tu escape room en Buenos Aires."}</p>
            </header>
            <SiteFaq locale={locale} />
        </main>
    </>;
}
