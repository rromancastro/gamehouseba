"use client";
import { useEffect, useState } from "react";
import { Star, Textura } from "../../components";
import Link from "next/link";

export const CumpleaniosHeader = () => {

    const [animStep, setAnimStep] = useState(1);
    useEffect(() => {
        const interval = setInterval(() => {
            setAnimStep(prev => (prev < 2 ? prev + 1 : 1));
        }, 600);

        return () => clearInterval(interval);
    }, []);

    return (
        <section id="cumpleaniosHeader">
            <Star width={'17vh'} top={'45vh'} right={'15vw'} opacity={animStep == 1 ? 1 : 0} />
            <Star width={'10vh'} top={'25vh'} right={'80vw'} opacity={animStep == 2 ? 1 : 0} />
            <div id="cumpleaniosHeaderTextura">
                <Textura select={'curvas-verde-aqua'} />
            </div>
            <article>
                <h1>cumpleaños <br /> en game house</h1>
                <p>Escape rooms inmersivos + salón exclusivo + gastronomìa</p>
                <Link href={'/'}>Reservá tu fecha</Link>
                <div id="cumpleaniosHeaderVideo"></div>
            </article>
        </section>
    );
};
