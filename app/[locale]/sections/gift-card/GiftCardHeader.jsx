"use client";
import { useEffect, useState } from "react";
import { GiftCardComponent, Star, Textura } from "../../components";
import Link from "next/link";

export const GiftCardHeader = () => {

    const [animStep, setAnimStep] = useState(1);
    useEffect(() => {
        const interval = setInterval(() => {
            setAnimStep(prev => (prev < 2 ? prev + 1 : 1));
        }, 600);

        return () => clearInterval(interval);
    }, []);

    return (
        <section id="giftCardHeader">
            <Star width={'17vh'} top={'45vh'} right={'15vw'} opacity={animStep == 1 ? 1 : 0} />
            <Star width={'10vh'} top={'25vh'} right={'80vw'} opacity={animStep == 2 ? 1 : 0} />
            <div id="giftCardHeaderTextura">
                <Textura select={'espiral-rosa-verde'} />
            </div>
            <article>
                <h1>una gift card <br /> para cuando quieras</h1>
                <p>Regalá una experiencia inolvidable, usala cuando quieras.</p>
            </article>
        </section>
    );
};
