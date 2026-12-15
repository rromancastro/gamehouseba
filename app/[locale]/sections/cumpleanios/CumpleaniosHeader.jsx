"use client";
import { useEffect, useState } from "react";
import { Star } from "../../components/Star";
import { Textura } from "../../components/Textura";
import { Video } from "../../components/Video";
import Link from "next/link";
import { useIsMobile } from "../../helpers/useIsMobile";
import { useLocale, useTranslations } from "next-intl";

export const CumpleaniosHeader = () => {
    const t = useTranslations('cumpleanios.header');
    const locale = useLocale();

    const isMobile = useIsMobile(1252);

    const [animStep, setAnimStep] = useState(1);
    useEffect(() => {
        const interval = setInterval(() => {
            setAnimStep(prev => (prev < 2 ? prev + 1 : 1));
        }, 600);

        return () => clearInterval(interval);
    }, []);

    return (
        <header id="cumpleaniosHeader">
            <div>
                <Textura select={"curvas-verde-aqua"} rotate="0deg" />
                <h1>{t('title')}</h1>
                <p className="birthdayHeaderDescription">{locale === 'es' ? 'Una misión de 60 minutos en una sala real y después, el festejo en un salón exclusivo para ustedes.' : 'A 60-minute mission in a real room, followed by a celebration in a private party room just for you.'}</p>
                <p className="birthdayHeaderDetails">
                    <span>{locale === 'es' ? '🎂 Desde 10 años' : '🎂 Ages 10+'}</span>
                    <span>{locale === 'es' ? '👥 De 10 a 32 chicos' : '👥 10 to 32 children'}</span>
                    <span>{locale === 'es' ? 'Desde $29.000 por chico' : 'From $29,000 per child'}</span>
                </p>
                <Link href="#consulta-cumple" className="button-g">{t('button')}</Link>
                <Star width={isMobile ? '5vh' : '10vh'} top={isMobile ? '11vh' : '22vh'} right={isMobile ? '83vw' : '80vw'} opacity={animStep == 1 ? 1 : 0} />
                <Star width={isMobile ? '8vh' : '20vh'} top={isMobile ? '30vh' : '46vh'} right={isMobile ? '5vw' : '15vw'} opacity={animStep == 2 ? 1 : 0} />
            </div>
            <article>
                <Video src="/cumpleanios/cumpleanios.mp4" poster="/cumpleanios/1.avif" description={locale === 'es' ? 'Un cumpleaños en Game House Recoleta: sala de escape y festejo en el salón' : 'A birthday at Game House Recoleta: escape room and party room celebration'} />
            </article>
        </header>
    );
};
