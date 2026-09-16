import Link from "next/link"
import { useTranslations } from "next-intl"
import { FaqItem } from "../../components/FaqItem"

export const FaqSecondSection = () => {
    const t = useTranslations('faqPage.questions')
    const items = t.raw('items')

    return <section id="faqSecondSection">
        <div>
            {items.map((item, index) => <FaqItem key={index} question={item.question}>
                {item.answer}
            </FaqItem>)}
        </div>
        <p>{t('otherQuestion')}</p>
        <Link className="button-a" target="_blank" href={`https://wa.me/5491164990581?text=${encodeURIComponent(t('whatsappMessage'))}`}>{t('button')}</Link>
    </section>
}
