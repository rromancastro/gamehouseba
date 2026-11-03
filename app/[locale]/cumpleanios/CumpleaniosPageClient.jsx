"use client";

import { FooterMini } from "../components/FooterMini";
import { Navbar } from "../components/Navbar";
import { useIsMobile } from "../helpers/useIsMobile";
import { CumpleaniosEighthSection, CumpleaniosFifthSection, CumpleaniosFourthSection, CumpleaniosHeader, CumpleaniosNinthSection, CumpleaniosSecondSection, CumpleaniosSixthSection, CumpleaniosThirdSection } from "../sections";

export default function CumpleaniosPageClient() {
    const isMobile = useIsMobile(769);

    return <>
        <Navbar />
        {!isMobile ? <>
            <CumpleaniosHeader />
            <CumpleaniosNinthSection />
            <CumpleaniosSecondSection />
            <CumpleaniosThirdSection />
            <CumpleaniosFourthSection />
            <CumpleaniosFifthSection />
            <CumpleaniosSixthSection />
            <CumpleaniosEighthSection />
        </> : <>
            <CumpleaniosHeader />
            <CumpleaniosNinthSection />
            <CumpleaniosFifthSection />
            <CumpleaniosSixthSection />
            <CumpleaniosSecondSection />
            <CumpleaniosEighthSection />
        </>}
        <FooterMini />
    </>;
}
