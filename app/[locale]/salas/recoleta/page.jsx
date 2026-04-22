import { FooterMini, Navbar, ReviewsCarousel } from "@/app/[locale]/components";
import { RecoletaFifthSection, RecoletaFourthSection, RecoletaHeader, RecoletaSecondSection, RecoletaSixthSection, RecoletaThirdSection } from "@/app/[locale]/sections";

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
