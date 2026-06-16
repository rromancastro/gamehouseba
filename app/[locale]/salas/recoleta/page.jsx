import { FooterMini, Navbar, ReviewsCarousel } from "@/app/[locale]/components";
import { createGenerateMetadata } from "@/app/lib/seo";
import { RecoletaFifthSection, RecoletaFourthSection, RecoletaHeader, RecoletaSecondSection, RecoletaSixthSection, RecoletaThirdSection } from "@/app/[locale]/sections";

export const generateMetadata = createGenerateMetadata("/salas/recoleta");

export default function Recoleta() {
    return <>
        <Navbar />
        <RecoletaHeader />
        <RecoletaSecondSection />
        <RecoletaThirdSection />
        <RecoletaFourthSection />
        <RecoletaFifthSection />
        <ReviewsCarousel />
        <RecoletaSixthSection />
        <FooterMini />
    </>
}
