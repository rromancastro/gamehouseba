"use client";
import { Star, Textura } from "../../components"
import Image from "next/image";
import Link from "next/link"
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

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
        <Link href={'/reservar'} className="button-g">{t('button')}</Link>

        <Star width={'4%'} top={'30%'} right={'60%'} opacity={animStep === 1 ? '1' : 0} />
        <Star width={'5%'} top={'80%'} right={'40%'} opacity={animStep === 2 ? '1' : 0} />

        <div>
            <Textura select={'ondas-naranja-verde'} />
        </div>
        <Image src="/newyork/header.png" alt={t('imageAlt')} width={1000} height={500} />
    </section>
}
