import "@/app/[locale]/sass/pages/precios.scss";
import { Navbar } from "../components/Navbar";
import { FooterMini } from "../components/FooterMini";
import { Textura } from "../components/Textura";
import { PricingSimulator } from "../components/PricingSimulator";
import { getLocaleMessages } from "@/app/lib/localeMessages";
import { createGenerateMetadata } from "@/app/lib/seo";

export const generateMetadata = createGenerateMetadata("/precios");

export default async function Precios({ params }) {
    const { locale } = await params;
    const messages = getLocaleMessages(locale);

    return <>
        <Navbar />
        <main id="pricesPage">
            <header id="pricesHeader">
                <h1>{messages.pricingPage.title}</h1>
                <p>{messages.pricingPage.subtitle}</p>
                <Textura select="ondas-naranja-celeste" />
            </header>
            <div className="pricesPageContent">
                <PricingSimulator />
            </div>
        </main>
        <FooterMini />
    </>;
}
