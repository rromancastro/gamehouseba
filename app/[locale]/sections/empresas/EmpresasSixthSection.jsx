"use client";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useState } from "react";

export const EmpresasSixthSection = () => {
    const t = useTranslations('common.gallery');

    const [fotoSelected, setFotoSelected] = useState(1);
    return (
        <section id="empresasSixthSection">
            <h2>{t('title').split('\n')[0]} <br /> {t('title').split('\n')[1]}</h2>
            <article>
                <Image id="imagenPrincipal" src={`/empresas/${fotoSelected}.avif`} alt={t('alt')} width={1000} height={1000} />
                <div>
                    <Image onClick={() => setFotoSelected(1)} style={{ opacity: fotoSelected == 1 ? '1' : '.5' }} src={`/empresas/1.avif`} alt={t('alt')} width={300} height={300} />
                    <Image onClick={() => setFotoSelected(2)} style={{ opacity: fotoSelected == 2 ? '1' : '.5' }} src={`/empresas/2.avif`} alt={t('alt')} width={300} height={300} />
                    <Image onClick={() => setFotoSelected(3)} style={{ opacity: fotoSelected == 3 ? '1' : '.5' }} src={`/empresas/3.avif`} alt={t('alt')} width={300} height={300} />
                    <Image onClick={() => setFotoSelected(4)} style={{ opacity: fotoSelected == 4 ? '1' : '.5' }} src={`/empresas/4.avif`} alt={t('alt')} width={300} height={300} />
                    <Image onClick={() => setFotoSelected(5)} style={{ opacity: fotoSelected == 5 ? '1' : '.5' }} src={`/empresas/5.avif`} alt={t('alt')} width={300} height={300} />
                    <Image onClick={() => setFotoSelected(6)} style={{ opacity: fotoSelected == 6 ? '1' : '.5' }} src={`/empresas/6.avif`} alt={t('alt')} width={300} height={300} />
                    <Image onClick={() => setFotoSelected(7)} style={{ opacity: fotoSelected == 7 ? '1' : '.5' }} src={`/empresas/7.avif`} alt={t('alt')} width={300} height={300} />
                    <Image onClick={() => setFotoSelected(8)} style={{ opacity: fotoSelected == 8 ? '1' : '.5' }} src={`/empresas/8.avif`} alt={t('alt')} width={300} height={300} />
                    <Image onClick={() => setFotoSelected(9)} style={{ opacity: fotoSelected == 9 ? '1' : '.5' }} src={`/empresas/9.avif`} alt={t('alt')} width={300} height={300} />
                    <Image onClick={() => setFotoSelected(10)} style={{ opacity: fotoSelected == 10 ? '1' : '.5' }} src={`/empresas/10.avif`} alt={t('alt')} width={300} height={300} />
                </div>
            </article>
        </section>
    );
};
