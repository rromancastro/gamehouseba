"use client";

import { FooterMini, Navbar } from "../components";
import { useIsMobile } from "../helpers/useIsMobile";
import { CumpleaniosEighthSection, CumpleaniosFifthSection, CumpleaniosFourthSection, CumpleaniosHeader, CumpleaniosSecondSection, CumpleaniosSixthSection, CumpleaniosThirdSection } from "../sections";

export default function CumpleaniosPageClient() {
    const isMobile = useIsMobile(769);

    return <>
        <Navbar />
        {!isMobile ? <>
            <CumpleaniosHeader />
            <CumpleaniosSecondSection />
            <CumpleaniosThirdSection />
            <CumpleaniosFourthSection />
            <CumpleaniosFifthSection />
            <CumpleaniosSixthSection />
            <CumpleaniosEighthSection />
        </> : <>
            <CumpleaniosHeader />
            <CumpleaniosFifthSection />
            <CumpleaniosSixthSection />
            <CumpleaniosSecondSection />
            <CumpleaniosEighthSection />
        </>}
        <FooterMini />
    </>;
}
