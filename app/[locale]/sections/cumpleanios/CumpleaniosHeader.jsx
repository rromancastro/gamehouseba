"use client";
import { useEffect, useState } from "react";
import { Star } from "../../components/Star";
import { Textura } from "../../components/Textura";
import { Video } from "../../components/Video";
import Link from "next/link";
import { useIsMobile } from "../../helpers/useIsMobile";
import { useTranslations } from "next-intl";

export const CumpleaniosHeader = () => {
    const t = useTranslations('cumpleanios.header');

    const isMobile = useIsMobile(1252);

    const [animStep, setAnimStep] = useState(1);
    useEffect(() => {
        const interval = setInterval(() => {
            setAnimStep(prev => (prev < 2 ? prev + 1 : 1));
        }, 600);

        return () => clearInterval(interval);
    }, []);

    return (
        <section id="cumpleaniosHeader">
            <div>
                <Textura select={"curvas-verde-aqua"} rotate="0deg" />
                <h1>{t('title')}</h1>
                <p>{t('subtitle')}</p>
                <Link target="_blank" href={'https://wa.me/5491153258977?text=Hola!'} className="button-g">{t('button')}</Link>
                <Star width={isMobile ? '5vh' : '10vh'} top={isMobile ? '11vh' : '22vh'} right={isMobile ? '83vw' : '80vw'} opacity={animStep == 1 ? 1 : 0} />
                <Star width={isMobile ? '8vh' : '20vh'} top={isMobile ? '30vh' : '46vh'} right={isMobile ? '5vw' : '15vw'} opacity={animStep == 2 ? 1 : 0} />
            </div>
            <article>
                <Video src="/cumpleanios/cumpleanios.mp4" />
            </article>
        </section>
    );
};
