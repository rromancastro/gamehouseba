import { useTranslations } from "next-intl";

export const NewYorkThirdSection = () => {
    const t = useTranslations('common.prices');
    const prices = t.raw('items');

    return <section id="newYorkThirdSetion">
        <h2>{t('title').split('\n')[0]} <br /> {t('title').split('\n')[1]}</h2>
        <div>
            {prices.map((item) => <p key={item.players}>{item.players} <span>{item.price}</span></p>)}
        </div>
        
    </section>
}
