import Link from "next/link"
import { useTranslations } from "next-intl"
import { Textura } from "../../components/Textura";

export const EmpresasNinthSection = () => {
    const t = useTranslations('empresas.ninthSection')
    const reasons = t.raw('reasons')

    return <section  id="empresasNinthSection">
        <article>
            <h2>{t('title')}</h2>
            <p>{t('description')}</p>
            <Textura select={'gotas-rosa-verde'} />
        </article>
        <article>
            <h2>{t('reasonsTitle')}</h2>
            {reasons.map((reason, index) => <p key={index}><span>{index + 1}.</span> {reason}</p>)}
            <Link className="button-a" target="_blank" href='https://wa.me/5491153258977?text=Hola!'>{t('button')}</Link>
        </article>
    </section>
}
