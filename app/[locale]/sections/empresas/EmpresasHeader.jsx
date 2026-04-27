"use client";
import { useEffect, useState } from "react";
import { Star, Textura } from "../../components";
import Link from "next/link";
import { useIsMobile } from "../../helpers/useIsMobile";

export const EmpresasHeader = () => {

    const isMobile = useIsMobile(1252);

    const [animStep, setAnimStep] = useState(1);
    useEffect(() => {
        const interval = setInterval(() => {
            setAnimStep(prev => (prev < 2 ? prev + 1 : 1));
        }, 600);

        return () => clearInterval(interval);
    }, []);

    return (
        <section id="empresasHeader">
        <div>
            <Textura select={"espiral-naranja-verde"} rotate="0deg" />
            <h1>Organizá tu evento con nosotros</h1>
            <p>Nada mejor para fortalecer a tu equipo que encerrarlos en una sala de escape.</p>
            <Link href={'/'} className="button-g">Contactános por whatsapp</Link>
            <Star width={'10vh'} top={'22vh'} right={'80vw'} opacity={animStep == 1 ? 1 : 0} />
            <Star width={'20vh'} top={'46vh'} right={'15vw'} opacity={animStep == 2 ? 1 : 0} />
        </div>
        <article></article>
    </section>
    );
};
