import "@/app/[locale]/sass/pages/empresas.scss";
import { FooterMini } from "../components/FooterMini";
import { Navbar } from "../components/Navbar";
import { createGenerateMetadata } from "@/app/lib/seo";
import { EmpresasEighthSection, EmpresasFifthSection, EmpresasFourthSection, EmpresasHeader, EmpresasNinthSection, EmpresasSecondSection, EmpresasSeventhSection, EmpresasSixthSection, EmpresasThirdSection } from "../sections";

export const generateMetadata = createGenerateMetadata("/empresas");

export default function Empresas() {
    return <>
        <Navbar />
        <EmpresasHeader />
        <EmpresasSecondSection />
        <EmpresasNinthSection />
        <EmpresasThirdSection />
        <EmpresasFourthSection />
        <EmpresasFifthSection />
        <EmpresasSixthSection />
        <EmpresasSeventhSection />
        <EmpresasEighthSection />
        <FooterMini />
    </>
}
