import { FooterMini, Navbar } from "../components";
import { CumpleaniosEighthSection, CumpleaniosFifthSection, CumpleaniosFourthSection, CumpleaniosHeader, CumpleaniosSecondSection, CumpleaniosSeventhSection, CumpleaniosSixthSection, CumpleaniosThirdSection } from "../sections";

export default function Cumpleanios() {
    return <>
        <Navbar />
        <CumpleaniosHeader />
        <CumpleaniosSecondSection />
        <CumpleaniosThirdSection />
        <CumpleaniosFourthSection />
        <CumpleaniosFifthSection />
        <CumpleaniosSixthSection />
        <CumpleaniosSeventhSection />
        <CumpleaniosEighthSection />
        <FooterMini />
    </>
}