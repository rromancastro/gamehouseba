import { FooterMini, Navbar } from "../components";
import { FaqHeader } from "../sections";
import { FaqSecondSection } from "../sections/faq/FaqSecondSection";

export default function FAQPage() {
    return <>
        <Navbar />
        <FaqHeader />
        <FaqSecondSection />
        <FooterMini />
    </>
}