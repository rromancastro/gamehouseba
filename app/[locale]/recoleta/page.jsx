import "@/app/[locale]/sass/pages/recoleta.scss";
import { Navbar, ReviewsCarousel } from "@/app/[locale]/components";
import { buildBreadcrumbListJsonLd, buildRecoletaLocalBusinessJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { RecoletaEigthSection, RecoletaFifthSection, RecoletaFourthSection, RecoletaHeader, RecoletaSecondSection, RecoletaSeventhSection, RecoletaSixthSection } from "@/app/[locale]/sections";
import { RecoletaThirdSection } from "../sections/recoleta/RecoletaThirdSection";
import {getVenueHoursForRender} from '@/app/lib/publicVenueHours';

export const generateMetadata = createGenerateMetadata("/recoleta");

export default async function Recoleta({ params }) {
    const { locale } = await params;
    const hours = await getVenueHoursForRender();

    return <>
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
                __html: JSON.stringify(buildRecoletaLocalBusinessJsonLd(hours)),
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
        <main id="main-content" tabIndex={-1}>
        <RecoletaHeader />
        <RecoletaSeventhSection />
        <RecoletaSecondSection />
        <RecoletaThirdSection />
        <RecoletaEigthSection />
        <RecoletaFifthSection />
        <ReviewsCarousel />
        <RecoletaSixthSection />
        </main>
    </>
}
