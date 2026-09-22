import "@/app/[locale]/sass/pages/recoleta.scss";
import { FooterMini, Navbar, ReviewsCarousel } from "@/app/[locale]/components";
import { buildBreadcrumbListJsonLd, buildRecoletaLocalBusinessJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { RecoletaEigthSection, RecoletaFifthSection, RecoletaFourthSection, RecoletaHeader, RecoletaSecondSection, RecoletaSeventhSection, RecoletaSixthSection, RecoletaThirdSection } from "@/app/[locale]/sections";

export const generateMetadata = createGenerateMetadata("/recoleta");

export default async function Recoleta({ params }) {
    const { locale } = await params;

    return <>
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
                __html: JSON.stringify(buildRecoletaLocalBusinessJsonLd()),
            }}
        />
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
                __html: JSON.stringify(buildBreadcrumbListJsonLd(locale, [
                    { name: "Recoleta", path: "/recoleta" },
                ])),
            }}
        />
        <Navbar />
        <RecoletaHeader />
        <RecoletaSeventhSection />
        <RecoletaSecondSection />
        <RecoletaThirdSection />
        <RecoletaEigthSection />
        <RecoletaFifthSection />
        <ReviewsCarousel />
        <RecoletaSixthSection />
        <FooterMini />
    </>
}
