"use client"
import { Star, Textura } from "@/app/components"
import Link from "next/link"
import { useEffect, useState } from "react";

export const SedesHeaderSection = () => {

    const [animStep, setAnimStep] = useState(1);
    useEffect(() => {
        const interval = setInterval(() => {
            setAnimStep(prev => (prev < 2 ? prev + 1 : 1));
        }, 600);

        return () => clearInterval(interval);
    }, []);

    return <section id="sedesHeaderSetion">
        <div>
            <Textura select={"ondas-naranja-celeste"} rotate="0deg" />
            <h1>la experiencia que <br />todos quieren vivir <br /> en BUENOS AIRES</h1>
            <p>Y después volver a jugar.</p>
            <Link href={'/'} className="button-g">Ver turnos disponibles</Link>
            <Star width={'10vh'} top={'22vh'} right={'80vw'} opacity={animStep == 1 ? 1 : 0} />
            <Star width={'20vh'} top={'46vh'} right={'15vw'} opacity={animStep == 2 ? 1 : 0} />
        </div>
        <article></article>
    </section>
}