"use client";
import { useEffect, useState } from "react";
import { Star, Textura} from "../../components";
import Link from "next/link";
import { useIsMobile } from "../../helpers/useIsMobile";
import { useTranslations } from "next-intl";

export const SalasPageHeader = () => {
    const t = useTranslations('salasPage.header');

    const isMobile = useIsMobile(1252);

    const [animStep, setAnimStep] = useState(1);
    useEffect(() => {
        const interval = setInterval(() => {
            setAnimStep(prev => (prev < 2 ? prev + 1 : 1));
        }, 600);

        return () => clearInterval(interval);
    }, []);

    return (
        <section id="salasPageHeader">
        <div>
            <Textura select={"ondas-naranja-celeste"} rotate="0deg" />
            <h1>{t('title')}</h1>
            <p>{t('subtitle')}</p>
            <Link target="_blank" rel="noopener noreferrer" href={`https://wa.me/5491153258977?text=${encodeURIComponent(t('whatsappMessage'))}`} className="button-g">{t('button')}</Link>
            <Star width={isMobile ? '5vh' : '10vh'} top={isMobile ? '11vh' : '22vh'} right={isMobile ? '83vw' : '80vw'} opacity={animStep == 1 ? 1 : 0} />
            <Star width={isMobile ? '8vh' : '20vh'} top={isMobile ? '40vh':'46vh'} right={isMobile ? '5vw':'15vw'} opacity={animStep == 2 ? 1 : 0} />
         </div>
    </section>
    );
};
