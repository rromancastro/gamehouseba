import "@/app/[locale]/sass/pages/faq.scss";
import { FooterMini } from "../components/FooterMini";
import { Navbar } from "../components/Navbar";
import { FaqHeader } from "../sections";
import { FaqSecondSection } from "../sections/faq/FaqSecondSection";
import { buildFaqPageJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { getLocaleMessages } from "@/app/lib/localeMessages";

export const generateMetadata = createGenerateMetadata("/faq");

export default async function FAQPage({ params }) {
    const { locale } = await params;
    const messages = getLocaleMessages(locale);

    return <>
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
                __html: JSON.stringify(buildFaqPageJsonLd(messages.faqPage.questions.items)).replace(/</g, "\\u003c"),
            }}
        />
        <Navbar />
        <FaqHeader />
        <FaqSecondSection />
        <FooterMini />
    </>
}
