"use client"
import Image from "next/image"
import { useEffect, useState } from "react"
import { useInView } from "react-intersection-observer";
import { useIsMobile } from "../../helpers/useIsMobile";
import { useTranslations } from "next-intl";

export const HomeSecondSection = () => {
    const t = useTranslations('home.secondSection');

    const isMobile = useIsMobile(1252);


    const { ref, inView } = useInView({
        threshold: isMobile ? 0.7 : 1,
        triggerOnce: true,
    });


    const [animStep, setAnimStep] = useState(0);

    useEffect(() => {
        if (!inView) return;
        const timers = [1, 2, 3].map(step => setTimeout(() => setAnimStep(step), step * 300));
        return () => timers.forEach(clearTimeout);
    }, [inView])

    return <section ref={ref} id="homeSecondSection">
            <article id="homeSecondSectionCardTextMobile">
                <p style={{ opacity: animStep >= 2 ? '1' : 0 }}>{t('description')}</p>
            </article>
        <article id="homeSecondSectionCard1">
            {   !isMobile ? 
                <Image src="/home/secondSection/card1.png" alt={t('imageAlt')} width={235} height={288} />
                :
                <Image src="/home/secondSection/card1mobile.png" alt={t('imageAlt')} width={235} height={288} />
            }
            <Image unoptimized className="homeSecondSectionPattern" src="/home/illustrations/stats-pattern.svg" width="1181" height="646" alt="" aria-hidden="true" loading="lazy" decoding="async" style={{ transform: animStep >= 3 ? 'translateX(-300px)' : 'translateX(0)' }} />
        </article>

        {!isMobile ? <div style={{ width: '800px' }}>

            <article id="homeSecondSectionCardText">
                <p style={{ opacity: animStep >= 2 ? '1' : 0 }}>{t('description')}</p>
            </article>
            
            <article style={{ width: '560px', transform: inView ? 'scaleX(1)' : 'scaleX(0.357143)' }} id="homeSecondSectionCard2">
                <h3 style={{ opacity: animStep >= 1 ? '1' : 0 }}>+3000</h3>
                <p style={{ opacity: animStep >= 1 ? '1' : 0 }}>{t('card1')}</p>
            </article>

            <article id="homeSecondSectionCard3">
                <h3 style={{ opacity: animStep >= 2 ? '1' : 0 }}>2</h3>
                <p style={{ opacity: animStep >= 2 ? '1' : 0 }}>{t('card2')}</p>
            </article>
                 
            <article id="homeSecondSectionCard4">
                <h3 style={{ opacity: animStep >= 2 ? '1' : 0 }}>7</h3>
                <p style={{ opacity: animStep >= 2 ? '1' : 0 }}>{t('card3')}</p>
            </article>

            <article style={{ width: '560px', transform: inView ? 'scaleX(1)' : 'scaleX(0.357143)' }} id="homeSecondSectionCard5">
                <h3 style={{ opacity: animStep >= 3 ? '1' : 0 }}>+200K</h3>
                <p style={{ opacity: animStep >= 3 ? '1' : 0 }}>{t('card4')}</p>
            </article>
        </div>
            :
        <div style={{ width: '800px' }}>

            <article style={{ width: '222px', transform: inView ? 'scaleX(1)' : 'scaleX(0.540541)' }} id="homeSecondSectionCard2">
                <h3 style={{ opacity: animStep >= 1 ? '1' : 0 }}>+3000K</h3>
                <p style={{ opacity: animStep >= 1 ? '1' : 0 }}>{t('card1')}</p>
            </article>

            <article id="homeSecondSectionCard3">
                <h3 style={{ opacity: animStep >= 2 ? '1' : 0 }}>2</h3>
                <p style={{ opacity: animStep >= 2 ? '1' : 0 }}>{t('card2')}</p>
            </article>

            <article id="homeSecondSectionCard4">
                <h3 style={{ opacity: animStep >= 2 ? '1' : 0 }}>7</h3>
                <p style={{ opacity: animStep >= 2 ? '1' : 0 }}>{t('card3')}</p>
            </article>

            <article style={{ width: '222px', transform: inView ? 'scaleX(1)' : 'scaleX(0.540541)' }} id="homeSecondSectionCard5">
                <h3 style={{ opacity: animStep >= 3 ? '1' : 0 }}>+200K</h3>
                <p style={{ opacity: animStep >= 3 ? '1' : 0 }}>{t('card4')}</p>
            </article>
        </div>}

    </section>
}
