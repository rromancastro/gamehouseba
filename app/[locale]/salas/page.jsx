import { FooterMini, Navbar } from "../components";
import { createGenerateMetadata } from "@/app/lib/seo";
import { SedesSecondSection, SedesHeaderSection } from "../sections";

export const generateMetadata = createGenerateMetadata("/salas");

export default function Sedes() {
    return <>
        <Navbar />
        <SedesHeaderSection />
        <SedesSecondSection />
        <FooterMini />
    </>    
}
