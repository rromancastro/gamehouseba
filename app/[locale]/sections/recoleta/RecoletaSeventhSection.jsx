import Image from "next/image"
import { useTranslations } from "next-intl"

export const RecoletaSeventhSection = () => {
    const t = useTranslations('recoleta.seventhSection')

    return <section id="recoletaSeventhSection">
        <div>
            <h2>{t('title')}</h2>
            <p>{t('description')}</p>
        </div>
        <Image src="/recoleta/seventhSection.png"
            alt={t('imageAlt')}
            width={1920}
            height={1080}
            priority
        />
    </section>
}