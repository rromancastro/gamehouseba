import "@/app/[locale]/sass/pages/new-york.scss";
import { Navbar, ReviewsCarousel } from "@/app/[locale]/components";
import { buildBreadcrumbListJsonLd, buildPalermoLocalBusinessJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { NewYorkFifthSection, NewYorkFourthSection, NewYorkHeader, NewYorkSecondSection, NewYorkSeventhSection, NewYorkSixthSection, RecoletaEigthSection } from "@/app/[locale]/sections";
import { NewYorkThirdSection } from "../sections/new-york/NewYorkThirdSection";
import {getVenueHoursForRender} from '@/app/lib/publicVenueHours';

export const generateMetadata = createGenerateMetadata("/palermo");

export default async function NewYork({ params }) {
    const { locale } = await params;
    const hours = await getVenueHoursForRender();

    return <>
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
                __html: JSON.stringify(buildPalermoLocalBusinessJsonLd(hours)),
            }}
        />
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
                __html: JSON.stringify(buildBreadcrumbListJsonLd(locale, [
                    { name: "New York", path: "/palermo" },
                ])),
            }}
        />
        <Navbar />
        <main id="main-content" tabIndex={-1}>
        <NewYorkHeader />
        <NewYorkSeventhSection />
        <NewYorkSecondSection />
        <NewYorkThirdSection />
        <RecoletaEigthSection />
        <NewYorkFifthSection />
        <ReviewsCarousel />
        <NewYorkSixthSection />
        </main>
    </>
}
