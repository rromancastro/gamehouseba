import Link from "next/link";
import { useTranslations } from "next-intl";

export const EmpresasEighthSection = () => {
    const t = useTranslations('empresas.agency');

    return (
        <section id="empresasEighthSection">
            <article>
                <h3>{t('title')}</h3>
                
                <div>
                    <p>{t('text1')}</p>
                    <Link target="_blank" href={'https://wa.me/5491153258977?text=Hola!'}>{t('button')}</Link>
                    <p>{t('text2')}</p>
                </div>
            </article>
        </section>
    );
};
