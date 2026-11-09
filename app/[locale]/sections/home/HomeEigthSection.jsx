"use client"
import Image from "next/image";
import { Star } from "../../components/Star";
import { useVisibleInterval } from "../../helpers/useVisibleInterval";
import { useRef, useState } from "react";
import { useIsMobile } from "../../helpers/useIsMobile";
import { FaqItem } from "../../components/FaqItem";
import { LinkComponent } from "../../components/LinkComponent";
import { useTranslations } from "next-intl";

export const HomeEigthSection = () => {
    const t = useTranslations('home.eighthSection');
    const intro = t.raw('intro');
    const items = t.raw('items');



    const isMobile = useIsMobile(1252);

    const [animStep, setAnimStep] = useState(1);
    const sectionRef = useRef(null);
    useVisibleInterval(sectionRef, () => {
        setAnimStep(prev => (prev < 3 ? prev + 1 : 1));
    }, 400);

    const [clockPos, setClockPos] = useState([0, 0]);
    function numeroAleatorio(min, max) {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }
    useVisibleInterval(sectionRef, () => {
        setClockPos([numeroAleatorio(-20, 20), numeroAleatorio(-50, 50)]);
    }, 1500);

    return <section ref={sectionRef} id="homeEigthSection">
        <div>
            <h3>{t('title')}</h3>
            <p>{intro.textStart} <b>{intro.boldOne}</b> {intro.textMiddle} <b>{intro.boldTwo}</b></p>

            <FaqItem question={items[0].question}>
                    {items[0].answerLine1} <br /> {items[0].answerLine2}
                </FaqItem>
            <FaqItem question={items[1].question}>
                    {items[1].answerLine1} <br />{items[1].answerLine2}
                </FaqItem>
            <FaqItem question={items[2].question}>
                    {items[2].answerLine1} <br />{items[2].answerLine2}
                </FaqItem>
            <FaqItem question={items[3].question}>
                    {items[3].answerLine1} <br />{items[3].answerLine2}
                </FaqItem>
            <FaqItem question={items[4].question}>
                    {items[4].answerLine1} <br /> {items[4].answerLine2}
                    <LinkComponent href={'/recoleta#recoletaThirdSetion'}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M12 5C5.693 5 2.633 10.683 2.09 11.808C2.06098 11.8678 2.0459 11.9335 2.0459 12C2.0459 12.0665 2.06098 12.1322 2.09 12.192C2.632 13.317 5.692 19 12 19C18.308 19 21.367 13.317 21.91 12.192C21.939 12.1322 21.9541 12.0665 21.9541 12C21.9541 11.9335 21.939 11.8678 21.91 11.808C21.368 10.683 18.308 5 12 5Z" stroke="#C6EF4C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M12 15C13.6569 15 15 13.6569 15 12C15 10.3431 13.6569 9 12 9C10.3431 9 9 10.3431 9 12C9 13.6569 10.3431 15 12 15Z" stroke="#C6EF4C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {items[4].link}
                    </LinkComponent>
                </FaqItem>
            <FaqItem id="dudaWhatsapp" showArrow={false} question={items[5].question}>
                    {items[5].answer}
                </FaqItem>

            <LinkComponent href={'/faq'}>{t('button')}</LinkComponent>
        </div>
        <Image unoptimized id="homeEigthSectionClock" src="/home/illustrations/faq-clock.svg" width="576" height="478" alt="" aria-hidden="true" loading="lazy" decoding="async" style={{ transform: `translate(${clockPos[0]}px, ${clockPos[1]}px)` }} />
        <Star width={'3%'} opacity={animStep == 1 ? '1' : '0'} top={isMobile ? "5%" : '45%'} right={isMobile ? "40%" : "40%"} />
        <Star width={'3%'} opacity={animStep == 2 ? '1' : '0'} top={isMobile ? "25%" : '69%'} right={isMobile ? "40%" : "26%"} />
        <Star width={'4%'} opacity={animStep == 3 ? '1' : '0'} top={isMobile ? "15%" : '15%'} right={isMobile ? "55%" : "23%"} />


    </section>
}
