"use client";
import { Star, Textura } from "../../components"
import Image from "next/image";
import Link from "next/link"
import { useEffect, useState } from "react";

export const NewYorkHeader = () => {

    const [animStep, setAnimStep] = useState(1);
    useEffect(() => {
        const interval = setInterval(() => {
            setAnimStep(prev => (prev < 2 ? prev + 1 : 1));
        }, 1000);

        return () => clearInterval(interval);
    }, []);

    return <section id="newYorkHeader">
        <h1>Nueva YORK</h1>
        <h2>llegó a <br /> palermo.</h2>
        <p>No es un juego, es una ciudad</p>
        <Link href={'/'} className="button-g">Ver turnos disponibles</Link>

        <Star width={'4%'} top={'30%'} right={'60%'} opacity={animStep === 1 ? '1' : 0} />
        <Star width={'5%'} top={'80%'} right={'40%'} opacity={animStep === 2 ? '1' : 0} />

        <div>
            <Textura select={'ondas-naranja-verde'} />
        </div>
        <Image src="/newyork/header.png" alt="header" width={1000} height={500} />
    </section>
}
