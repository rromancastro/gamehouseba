"use client";
import { useEffect, useState } from "react";
import { GiftCardComponent } from "../../components/GiftCardComponent";
import { Star } from "../../components/Star";
import { Textura } from "../../components/Textura";
import Link from "next/link";
import { useIsMobile } from "../../helpers/useIsMobile";
import { useTranslations } from "next-intl";

export const GiftCardHeader = () => {
    const t = useTranslations('giftCard.header');

    const isMobile = useIsMobile(1252);

    const [animStep, setAnimStep] = useState(1);
    useEffect(() => {
        const interval = setInterval(() => {
            setAnimStep(prev => (prev < 2 ? prev + 1 : 1));
        }, 600);

        return () => clearInterval(interval);
    }, []);

    return (
        <section id="giftCardHeader">
            <Star width={isMobile ? '5vh' : '10vh'} top={isMobile ? '11vh' : '22vh'} right={isMobile ? '83vw' : '80vw'} opacity={animStep == 1 ? 1 : 0} />
            <Star width={isMobile ? '8vh' : '20vh'} top={isMobile ? '30vh':'46vh'} right={isMobile ? '5vw':'15vw'} opacity={animStep == 2 ? 1 : 0} />
            <div id="giftCardHeaderTextura">
                <Textura select={'espiral-rosa-verde'} />
            </div>
            <article>
                <h1>{t('title').split('\n')[0]} <br /> {t('title').split('\n')[1]}</h1>
                <p>{t('subtitle')}</p>
            </article>
        </section>
    );
};
