"use client";

import { Navbar } from "../components/Navbar";
import { useIsMobile } from "../helpers/useIsMobile";
import { CumpleaniosEighthSection, CumpleaniosFifthSection, CumpleaniosFourthSection, CumpleaniosHeader, CumpleaniosNinthSection, CumpleaniosSecondSection, CumpleaniosSixthSection, CumpleaniosThirdSection } from "../sections";

export default function CumpleaniosPageClient() {
    const isMobile = useIsMobile(769);

    return <>
        <Navbar />
        <main id="main-content" tabIndex={-1}>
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
        </main>
    </>;
}
