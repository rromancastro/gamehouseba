import { FooterMini, Navbar, ReviewsCarousel } from "@/app/[locale]/components";
import { NewYorkFifthSection, NewYorkFourthSection, NewYorkHeader, NewYorkSecondSection, NewYorkSixthSection, NewYorkThirdSection } from "@/app/[locale]/sections";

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
