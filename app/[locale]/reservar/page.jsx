import { FooterMini, Navbar, TurneraComponent } from "../components";
import { buildFaqPageJsonLd, createGenerateMetadata } from "@/app/lib/seo";

export const generateMetadata = createGenerateMetadata("/reservar");

export default async function Reservar({ params }) {
    const { locale } = await params;
    const messages = (await import(`../../../messages/${locale}.json`)).default;
    const faqItems = messages.booking.faq.items;

    return <>
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
                __html: JSON.stringify(buildFaqPageJsonLd(faqItems)),
            }}
        />
        <Navbar />
        <TurneraComponent />
        <FooterMini />
    </>
}
