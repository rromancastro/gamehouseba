"use client"
import { useEffect, useState } from "react";
import { useInView } from "react-intersection-observer";
import { useIsMobile } from "../../helpers/useIsMobile";

export const RecoletaSecondSection = () => {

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
            }, 700);

            return () => clearInterval(interval);
        }
    }, [animStep, inView]);

    return <section ref={ref} id="recoletaSecondSetion">
        {!isMobile ? <> <article style={{width: animStep < 1 ? '211px' : '435px'}}>
            <h3 style={{opacity: animStep < 2 ? '0' : '1'}}>varias salas en una misma experiencia </h3>
            <p style={{opacity: animStep < 2 ? '0' : '1'}}>Cuando creés que terminaste...  empieza algo nuevo.</p>
        </article>
        <article style={{width: animStep < 3 ? '211px' : '323px', height: animStep < 3 ? '211px' : '225px'}}>
            <h3 style={{opacity: animStep < 4 ? '0' : '1'}}>Salas para todos los niveles</h3>
            <p style={{opacity: animStep < 4 ? '0' : '1'}}>Desde tu primera vez hasta los más expertos.</p>
        </article>
        <article style={{width: animStep < 5 ? '211px' : '323px'}}>
            <h3 style={{opacity: animStep < 6 ? '0' : '1'}}>Experiencia 100% Inmersiva</h3>
            <p style={{opacity: animStep < 6 ? '0' : '1'}}>No venís a jugar. Venís a vivirlo.</p>
        </article>
        </>:<><article style={{width: animStep < 1 ? '143px' : '358px'}}>
            <h3 style={{opacity: animStep < 2 ? '0' : '1'}}>varias salas en una misma experiencia </h3>
            <p style={{opacity: animStep < 2 ? '0' : '1'}}>Cuando creés que terminaste...  empieza algo nuevo.</p>
        </article>
        <article style={{width: animStep < 3 ? '125px' : '306px', height: animStep < 3 ? '125px' : '169px'}}>
            <h3 style={{opacity: animStep < 4 ? '0' : '1'}}>Salas para todos los niveles</h3>
            <p style={{opacity: animStep < 4 ? '0' : '1'}}>Desde tu primera vez hasta los más expertos.</p>
        </article>
        <article style={{width: animStep < 5 ? '125px' : '353px'}}>
            <h3 style={{opacity: animStep < 6 ? '0' : '1'}}>Experiencia 100% Inmersiva</h3>
            <p style={{opacity: animStep < 6 ? '0' : '1'}}>No venís a jugar. Venís a vivirlo.</p>
        </article>
        </>}
    </section>
}