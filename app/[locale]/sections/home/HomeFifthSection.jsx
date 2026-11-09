"use client"
import Image from "next/image";
import { LinkComponent } from "../../components/LinkComponent";
import { Star } from "../../components/Star";
import { useVisibleInterval } from "../../helpers/useVisibleInterval";
import { useRef, useState } from "react";
import { useIsMobile } from "../../helpers/useIsMobile";
import { useTranslations } from "next-intl";

export const HomeFifthSection = () => {
    const t = useTranslations('home.fifthSection');

    const isMobile = useIsMobile(768);

    const [animStep, setAnimStep] = useState(1);
    const sectionRef = useRef(null);
    useVisibleInterval(sectionRef, () => {
        setAnimStep(prev => (prev < 3 ? prev + 1 : 1));
    }, 400);

    return <section ref={sectionRef} id="homeFifthSection">
        <article>
            <div>
                <h3>{t('birthday.title1')} <br />{t('birthday.title2')} <br />{t('birthday.title3')}</h3>
                <p>{t('birthday.subtitle')}</p>
                <LinkComponent href={'/cumpleanios'}>{t('birthday.link')}</LinkComponent>
                <p>{t('birthday.note')}</p>
            </div>
            <Image unoptimized className="fifthSectionSvg" src="/home/illustrations/birthday.svg" width="549" height="424" alt="" aria-hidden="true" loading="lazy" decoding="async" />
            <Star width={isMobile ? '15%' : '6%'} opacity={animStep == 1 ? 1 : 0} top={isMobile ? '5%' : '25%'} right={isMobile ? '20%' : "32%"} />
            <Star width={isMobile ? '10%' : '3%'} opacity={animStep == 2 ? 1 : 0} top={isMobile ? '20%' : '40%'} right={isMobile ? '80%' : "40%"} />
            <Star width={isMobile ? '8%' : '3%'} opacity={animStep == 2 ? 1 : 0} top={isMobile ? '40%' : '24%'} right={isMobile ?'25%' : "20%"} />
            <Star width={isMobile ? '10%' : '5%'} opacity={animStep == 3 ? 1 : 0} top={isMobile ? '10%' : '55%'} right={isMobile ? '65%' : "21%"} />
        </article>
        <article>
            <div>
                <h3>{t('corporate.title1').toLowerCase()} {!isMobile && <br />}{t('corporate.title2').toLowerCase()} <br />{t('corporate.title3').toLowerCase()}</h3>
                <p>{t('corporate.subtitle')}</p>
                <LinkComponent href={'/empresas'}>{t('corporate.link')}</LinkComponent>
                <p>{t('corporate.note')}</p>
            </div>
            <Image unoptimized className="fifthSectionSvg" src="/home/illustrations/corporate.svg" width="502" height="438" alt="" aria-hidden="true" loading="lazy" decoding="async" />
            <Star width={isMobile ? '15%' : '6%'} opacity={animStep == 1 ? 1 : 0} top={isMobile ? '5%' : '60%'} right={isMobile ? '10%' : "57%"} />
            <Star width={isMobile ? '8%' : '3%'} opacity={animStep == 2 ? 1 : 0} top={isMobile ? '35%' : '38%'} right={isMobile ? '15%' : "83%"} />
            <Star width={isMobile ? '8%' : '3%'} opacity={animStep == 3 ? 1 : 0} top={isMobile ? '20%' : '20%'} right={isMobile ? '80%' : "55%"} />
        </article>
        <article>
            <div>
                <h3>{t('giftCard.title1').toUpperCase()} <br /> {t('giftCard.title2').toUpperCase()}</h3>
                <p>{t('giftCard.subtitle')}</p>
                <LinkComponent href={'/gift-card'}>{t('giftCard.link')}</LinkComponent>
                <p>{t('giftCard.note')}</p>
            </div>
            <Image unoptimized className="fifthSectionSvg" src="/home/illustrations/gift-card.svg" width="484" height="276" alt="" aria-hidden="true" loading="lazy" decoding="async" />
            <Star width={isMobile ? '15%' : '6%'} opacity={animStep == 1 ? 1 : 0} top={isMobile ? '5%' : '19%'} right={isMobile ? '15%' : "24%"} />
            <Star width={isMobile ? '10%' : '3%'} opacity={animStep == 2 ? 1 : 0} top={isMobile ? '15%' : '45%'} right={isMobile ? '80%' : "39%"} />
            <Star width={isMobile ? '10%' : '3%'} opacity={animStep == 3 ? 1 : 0} top={isMobile ? '35%' : '70%'} right={isMobile ? '20%' : "17%"} />
        </article>
    </section>
}
