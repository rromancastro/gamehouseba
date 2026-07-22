"use client";
import { Star, Textura, Video } from "../../components"
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { LinkComponent } from "../../components/LinkComponent";

export const NewYorkHeader = () => {
    const t = useTranslations('newYork.header');

    const [animStep, setAnimStep] = useState(1);
    useEffect(() => {
        const interval = setInterval(() => {
            setAnimStep(prev => (prev < 2 ? prev + 1 : 1));
        }, 1000);

        return () => clearInterval(interval);
    }, []);

    return <section id="newYorkHeader">
        <h1>{t('title')}</h1>
        <h2>{t('subtitle').split('\n')[0]} <br /> {t('subtitle').split('\n')[1]}</h2>
        <p>{t('description')}</p>
        <LinkComponent href={'/reservar?sala=theBarberShop'} className="button-g">{t('button')}</LinkComponent>

        <Star width={'4%'} top={'30%'} right={'60%'} opacity={animStep === 1 ? '1' : 0} />
        <Star width={'5%'} top={'80%'} right={'40%'} opacity={animStep === 2 ? '1' : 0} />

        <div>
            <Textura select={'ondas-naranja-verde'} />
        </div>
        <Video src="/newyork/newyork.mp4" />
        
    </section>
}
