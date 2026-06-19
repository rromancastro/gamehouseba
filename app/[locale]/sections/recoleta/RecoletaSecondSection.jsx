"use client"
import { useEffect, useState } from "react";
import { useInView } from "react-intersection-observer";
import { useIsMobile } from "../../helpers/useIsMobile";
import { useTranslations } from "next-intl";

export const RecoletaSecondSection = () => {
    const t = useTranslations('recoleta');
    const features = t.raw('features');

    const isMobile = useIsMobile(1253);

    const {inView, ref} = useInView({
        threshold: 0.5,
        triggerOnce: true,
    });

    const [animStep, setAnimStep] = useState(0);

    useEffect(() => {
        if (inView) {
            if (animStep === 7) return;

            const interval = setInterval(() => {
                setAnimStep(prev => prev + 1);
            }, 300);

            return () => clearInterval(interval);
        }
    }, [animStep, inView]);

    return <section ref={ref} id="recoletaSecondSetion">
        {!isMobile ? <> <article style={{width: animStep < 1 ? '211px' : '435px'}}>
            <h3 style={{opacity: animStep < 2 ? '0' : '1'}}>{features[0].title} </h3>
            <p style={{opacity: animStep < 2 ? '0' : '1'}}>{features[0].description}</p>
        </article>
        <article style={{width: animStep < 3 ? '211px' : '323px', height: animStep < 3 ? '211px' : '225px'}}>
            <h3 style={{opacity: animStep < 4 ? '0' : '1'}}>{features[1].title}</h3>
            <p style={{opacity: animStep < 4 ? '0' : '1'}}>{features[1].description}</p>
        </article>
        <article style={{width: animStep < 5 ? '211px' : '323px'}}>
            <h3 style={{opacity: animStep < 6 ? '0' : '1'}}>{features[2].title}</h3>
            <p style={{opacity: animStep < 6 ? '0' : '1'}}>{features[2].description}</p>
        </article>
        </>:<><article style={{width: '358px'}}>
            <h3 style={{opacity: 1}}>{features[0].title} </h3>
            <p style={{opacity: 1}}>{features[0].description}</p>
        </article>
        <article style={{width: '266px', height:'149px'}}>
            <h3 style={{opacity: 1}}>{features[1].title}</h3>
            <p style={{opacity: 1}}>{features[1].description}</p>
        </article>
        <article style={{width: '313px'}}>
            <h3 style={{opacity: 1}}>{features[2].title}</h3>
            <p style={{opacity: 1}}>{features[2].description}</p>
        </article>
        </>}
    </section>
}
