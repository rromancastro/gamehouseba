import { FooterMini, Navbar } from "../components";
import { EmpresasEighthSection, EmpresasFifthSection, EmpresasFourthSection, EmpresasHeader, EmpresasSecondSection, EmpresasSeventhSection, EmpresasSixthSection, EmpresasThirdSection } from "../sections";

export default function Empresas() {
    return <>
        <Navbar />
        <EmpresasHeader />
        <EmpresasSecondSection />
        <EmpresasThirdSection />
        <EmpresasFourthSection />
        <EmpresasFifthSection />
        <EmpresasSixthSection />
        <EmpresasSeventhSection />
        <EmpresasEighthSection />
        <FooterMini />
    </>
}