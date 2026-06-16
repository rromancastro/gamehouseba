import { FooterMini, Navbar, ReviewsCarousel } from "@/app/[locale]/components";
import { createGenerateMetadata } from "@/app/lib/seo";
import { NewYorkFifthSection, NewYorkFourthSection, NewYorkHeader, NewYorkSecondSection, NewYorkSixthSection, NewYorkThirdSection } from "@/app/[locale]/sections";

export const generateMetadata = createGenerateMetadata("/salas/new-york");

export default function NewYork() {
    return <>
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
