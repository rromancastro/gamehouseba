import { Textura } from "../../components/Textura";
import { useTranslations } from "next-intl";

export const EmpresasSecondSection = () => {
    const t = useTranslations('empresas.secondSection');
    const cards = t.raw('cards');

    return (
        <section id="empresasSecondSection">
            <h2>{t('title')}</h2>
            <div>
                <article>
                    <h3>{cards[0].split('\n')[0]} <br /> {cards[0].split('\n')[1]}</h3>
                </article>
                <article>
                    <h3>{cards[1].split('\n')[0]} <br /> {cards[1].split('\n')[1]}</h3>
                </article>
                <article>
                    <Textura autoplay={false} select={'curvas-verde-aqua'} />
                    <h3>{cards[2].split('\n')[0]} <br /> {cards[2].split('\n')[1]}</h3>
                </article>
                <article>
                    <h3>{cards[3].split('\n')[0]} <br /> {cards[3].split('\n')[1]}</h3>
                </article>
            </div>
        </section>
    );
};
