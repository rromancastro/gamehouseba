import Image from "next/image"
import Link from "next/link"
import { MdOutlineRemoveRedEye } from "react-icons/md"
import { LinkComponent } from "../../components/LinkComponent"
import { useTranslations } from "next-intl"

export const SedesSecondSection = () => {
    const t = useTranslations('sedes.secondSection')
    const buttons = useTranslations('common.buttons')

    return <section id="sedesSecondSetion">
        <h2>{t('title.normal')} <span>{t('title.highlight')}</span></h2>
        <div>
            <article>
                <div className="sedesSecondSectionArticleImagenContainer">
                    <Image src="/sedes/card1.png" alt={t('recoleta.imageAlt')} width={600} height={800} />
                </div>
                <h3>{t('recoleta.title.normal')} <span>{t('recoleta.title.highlight')}</span></h3>
                <LinkComponent href={'/salas/recoleta'} className="button-g">{buttons('viewRooms')}<MdOutlineRemoveRedEye size={24} /></LinkComponent>
            </article>
            <article>
                <div className="sedesSecondSectionArticleImagenContainer">
                    <Image src="/sedes/card2.png" alt={t('palermo.imageAlt')} width={600} height={800} />
                </div>
                <h3>{t('palermo.titleStart').split('\n')[0]} <br />{t('palermo.titleStart').split('\n')[1]} <br />{t('palermo.titleStart').split('\n')[2]} <span>{t('palermo.highlight')}</span></h3>
                <LinkComponent href={'/salas/new-york'} className="button-g">{buttons('viewRooms')}<MdOutlineRemoveRedEye size={24} /></LinkComponent>
            </article>
        </div>
    </section>
}
