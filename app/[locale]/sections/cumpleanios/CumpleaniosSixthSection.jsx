"use client";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

export const CumpleaniosSixthSection = ({title}) => {
    const t = useTranslations('common.gallery');
    const locale = useLocale();
    const photoAlt = number => locale === 'es'
        ? `Festejo de cumpleaños de chicos en Game House Recoleta, foto ${number}`
        : `Children celebrating a birthday at Game House Recoleta, photo ${number}`;

    const [fotoSelected, setFotoSelected] = useState(1);

    return (
        <section id="cumpleaniosSixthSection">
            <h2>{title || t('title')}</h2>
            <article>
                <Image id="imagenPrincipal" src={`/cumpleanios/${fotoSelected}.avif`} alt={photoAlt(fotoSelected)} width={1000} height={1000} sizes="(max-width: 760px) 75vw, 80vw" />
                <div>
                    {[1, 2, 3, 4].map(number => <button type="button" key={number} aria-label={photoAlt(number)}
                        aria-pressed={fotoSelected === number} onClick={() => setFotoSelected(number)}>
                        <Image src={`/cumpleanios/${number}.avif`} alt="" width={300} height={300} sizes="(max-width: 760px) 72px, 18vw" />
                    </button>)}
                </div>
            </article>
        </section>
    );
};
