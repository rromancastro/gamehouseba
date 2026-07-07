import { FooterMini, Navbar, ReviewsCarousel } from "@/app/[locale]/components";
import { buildBreadcrumbListJsonLd, buildPalermoLocalBusinessJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { NewYorkFifthSection, NewYorkFourthSection, NewYorkHeader, NewYorkSecondSection, NewYorkSixthSection, NewYorkThirdSection } from "@/app/[locale]/sections";

export const generateMetadata = createGenerateMetadata("/new-york");

export default async function NewYork({ params }) {
    const { locale } = await params;

    return <>
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
                __html: JSON.stringify(buildPalermoLocalBusinessJsonLd()),
            }}
        />
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
                __html: JSON.stringify(buildBreadcrumbListJsonLd(locale, [
                    { name: "New York", path: "/new-york" },
                ])),
            }}
        />
        <Navbar />
        <NewYorkHeader />
        <NewYorkSecondSection />
        <NewYorkThirdSection />
        <NewYorkFourthSection />
        <NewYorkFifthSection />
        <ReviewsCarousel />
        <NewYorkSixthSection />
        <FooterMini />
    </>
}
