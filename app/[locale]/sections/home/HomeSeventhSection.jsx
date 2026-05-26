import { Textura } from "../../components"
import { useTranslations } from "next-intl"

export const HomeSeventhSection = () => {
    const t = useTranslations('home.seventhSection')

    return <section id="homeSeventhSection">
        <Textura select="gotas-rosas-aqua" />
        <p data-text={t('title')}>{t('title')}</p>
    </section>
}
