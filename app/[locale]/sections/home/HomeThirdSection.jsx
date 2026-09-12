"use client"
import { useEffect, useState } from "react";
import { LinkComponent } from "../../components/LinkComponent";
import { useTranslations } from "next-intl";

export const HomeThirdSection = () => {
    const t = useTranslations('home.thirdSection');

    const [hover, setHover] = useState(false);
    
    return <section onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} id="homeThirdSection">
        <LinkComponent href={'/new-york'}>
            <div>
                <video style={{ transform: hover ? 'scale(1.1)' : 'scale(1)' }} autoPlay muted loop playsInline>
                    <source src="/newyork/newyork.mp4" type="video/mp4" />
                </video>
                <h3>{t('text1')}</h3>
                <h3>{t('text4')}</h3>
                <h2>{t('text3')}</h2>
                <h3>{t('text2')}</h3>
                <LinkComponent href={'/new-york'} className="button-g">{t('button')}</LinkComponent>
            </div>
        </LinkComponent>
    </section>
}
