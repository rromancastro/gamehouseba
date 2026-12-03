import "@/app/[locale]/sass/pages/salas.scss";
import { FooterMini } from "../components/FooterMini";
import { Navbar } from "../components/Navbar";
import { PricingSimulator } from "../components/PricingSimulator";
import { SalasPageHeader, SalasPageSecondSection } from "../sections";
import { buildBreadcrumbListJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { getLocaleMessages } from "@/app/lib/localeMessages";

export const generateMetadata = createGenerateMetadata("/salas");

export default async function Salas({ params }) {
    const { locale } = await params;
    const messages = getLocaleMessages(locale);

    return <>
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
                __html: JSON.stringify(buildBreadcrumbListJsonLd(locale, [
                    { name: messages.salasPage.breadcrumb, path: "/salas" },
                ])).replace(/</g, "\\u003c"),
            }}
        />
        <Navbar />
        <SalasPageHeader />
        <div className="salasPagePricing">
            <PricingSimulator />
        </div>
        <SalasPageSecondSection />
        <FooterMini />
    </>
}
