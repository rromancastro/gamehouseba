"use client";
import { useEffect, useState } from "react";
import { Star, Textura } from "../../components";
import Link from "next/link";

export const EmpresasHeader = () => {

    const [animStep, setAnimStep] = useState(1);
    useEffect(() => {
        const interval = setInterval(() => {
            setAnimStep(prev => (prev < 2 ? prev + 1 : 1));
        }, 600);

        return () => clearInterval(interval);
    }, []);

    return (
        <section id="empresasHeader">
            <Star width={'17vh'} top={'45vh'} right={'15vw'} opacity={animStep == 1 ? 1 : 0} />
            <Star width={'10vh'} top={'25vh'} right={'80vw'} opacity={animStep == 2 ? 1 : 0} />
            <div id="empresasHeaderTextura">
                <Textura select={'espiral-naranja-verde'} />
            </div>
            <article>
                <h1>Organizá tu evento <br /> con nosotros</h1>
                <p>Nada mejor para fortalecer a tu equipo que encerrarlos en una sala de escape.</p>
                <Link href={'/'}>Contactános por whatsapp</Link>
                <div id="empresasHeaderVideo"></div>
            </article>
        </section>
    );
};
