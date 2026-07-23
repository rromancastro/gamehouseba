"use client";
import { Star, Textura, Video } from "../../components"
import Image from "next/image";
import Link from "next/link"
import { useEffect, useState } from "react";
import { MdStarRate } from "react-icons/md"
import { useIsMobile } from "../../helpers/useIsMobile";
import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";

export const RecoletaHeader = () => {
    const t = useTranslations('recoleta.header');
    const locale = useLocale();

    const isMobile = useIsMobile(1025);

    const [animStep, setAnimStep] = useState(1);
    useEffect(() => {
        const interval = setInterval(() => {
            setAnimStep(prev => (prev < 2 ? prev + 1 : 1));
        }, 1000);

        return () => clearInterval(interval);
    }, []);

    return <section id="recoletaHeader">
        <p><MdStarRate />{t('rating')}</p>
        <h1>{t('title')}</h1>
        <h2>{t('subtitle').split('\n')[0]} <br /> {t('subtitle').split('\n')[1]}</h2>
        <p>{t('description')}</p>
        <Link href={`/${locale}/reservar?sede=recoleta`} className="button-g">{t('button')}</Link>

        {!isMobile && <Star width={'4%'} top={'30%'} right={'60%'} opacity={animStep === 1 ? '1' : 0} />}
        {!isMobile && <Star width={'5%'} top={'80%'} right={'40%'} opacity={animStep === 2 ? '1' : 0} />}

        <div>
            <Textura select={'espiral-rosa-verde'} />
        </div>
        <Video src="/home/heroVideo.mp4" />
        
    </section>
}
