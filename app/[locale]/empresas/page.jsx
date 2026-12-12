import "@/app/[locale]/sass/pages/empresas.scss";
import { Navbar } from "../components/Navbar";
import { SiteFaq } from "../components/SiteFaq";
import { createGenerateMetadata } from "@/app/lib/seo";
import { EmpresasEighthSection, EmpresasFifthSection, EmpresasFourthSection, EmpresasHeader, EmpresasNinthSection, EmpresasSecondSection, EmpresasSeventhSection, EmpresasSixthSection, EmpresasThirdSection } from "../sections";

export const generateMetadata = createGenerateMetadata("/empresas");

export default async function Empresas({ params }) {
    const { locale } = await params;
    return <>
        <Navbar />
        <main id="main-content" tabIndex={-1}>
        <EmpresasHeader />
        <EmpresasSecondSection />
        <EmpresasNinthSection />
        <EmpresasThirdSection />
        <EmpresasFourthSection />
        <EmpresasFifthSection />
        <EmpresasSixthSection />
        <EmpresasSeventhSection />
        <EmpresasEighthSection />
        <SiteFaq locale={locale} page="companies" />
        </main>
    </>
}
