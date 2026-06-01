"use client"
import Image from "next/image"
import { useEffect, useState } from "react";
import { LinkComponent } from "../../components/LinkComponent";
import { useTranslations } from "next-intl";

export const HomeThirdSection = () => {
    const t = useTranslations('home.thirdSection');

    const [hover, setHover] = useState(false);
    
    return <section onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} id="homeThirdSection">
        <LinkComponent href={'/salas/new-york'}>
            <div>
                <Image style={{ transform: hover ? 'scale(1.1)' : 'scale(1)' }} src="/home/thirdSection/bg.png" alt="thirdSection bg" width={1384} height={526} />
                <Image style={{ top: hover ? '-50vh' : null }} src="/home/thirdSection/newyork.png" alt="thirdSection newyork" width={520} height={1000} />
                <h3>{t('text1')}</h3>
                <h3>{t('text4')}</h3>
                <h2>{t('text3')}</h2>
                <h3>{t('text2')}</h3>
            </div>
        </LinkComponent>
    </section>
}
