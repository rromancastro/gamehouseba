import { FooterMini, Navbar, ReviewsCarousel } from "@/app/components";
import { RecoletaFifthSection, RecoletaFourthSection, RecoletaHeader, RecoletaSecondSection, RecoletaSixthSection, RecoletaThirdSection } from "@/app/sections";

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
