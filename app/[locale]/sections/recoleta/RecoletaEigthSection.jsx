import { useTranslations } from "next-intl"
import { LinkComponent } from "../../components/LinkComponent";

export const RecoletaEigthSection = () => {
    const t = useTranslations('recoleta.eighthSection')
    const steps = t.raw('steps')

    return <section id="recoletaEigthSection">
        <article>
            <div>
                <h2>{t('title')}</h2>
                <p>{t('description')}</p>
            </div>
            <div>
                {steps.map((step, index) => <p key={index}>
                    <span>{index + 1}.</span> {step}
                </p>)}
                <LinkComponent href={'/reservar'} className="button-a">{t('button')}</LinkComponent>
                <p>{t('note')}</p>
            </div>
        </article>
    </section>
}
