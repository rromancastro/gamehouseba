import Image from "next/image"
import { FaUsers } from "react-icons/fa6";
import { TbClock } from "react-icons/tb";
import { MdOutlineRemoveRedEye } from "react-icons/md";
import { Textura } from "../../components";
import { LinkComponent } from "../../components/LinkComponent";
import { useTranslations } from "next-intl";

export const HomeFourthSection = () => {
    const t = useTranslations('home.fourthSection');
    const buttons = useTranslations('common.buttons');
    const cards = useTranslations('common.cards');
    const theBarberShop = useTranslations('rooms.theBarberShop');
    const rooms = t.raw('rooms');

    return <section id="homeFourthSection">
        <h2>{t('title')}</h2>
        <p>{t('subtitle')}</p>

        <div>
            <article>
                <Textura select="curvas-verde-aqua" />
                <Image src="/salas/the-barber-shop/1.avif" alt="fourthSection card" width={372} height={328} />
                <div>
                    <h3>{rooms[1].title.split('\n')[0]} <br /> {rooms[1].title.split('\n')[1]}</h3>
                    <span>{theBarberShop('headerSubtitle')}</span>
                    <p>
                        <span>{rooms[1].players} <FaUsers /></span>
                        <span>{rooms[1].time} <TbClock /></span>
                        <span>{cards('difficultyLabel')} <b>{rooms[1].difficulty}</b></span>
                    </p>
                    <LinkComponent href={'/new-york/the-barber-shop'}>{buttons('roomInfo')}</LinkComponent>
                </div>
            </article>
            <article>
                <Textura select="gotas-rosa-verde" />
                <Image src="/salas/parana-airlines/1.avif" alt="fourthSection card" width={372} height={328} />
                <div>
                    <h3>{rooms[0].title.split('\n')[0]} <br /> {rooms[0].title.split('\n')[1]}</h3>
                    <p>
                        <span>{rooms[0].players} <FaUsers /></span>
                        <span>{rooms[0].time} <TbClock /></span>
                        <span>{cards('difficultyLabel')} <b>{rooms[0].difficulty}</b></span>
                    </p>
                    <LinkComponent href={'/recoleta/parana-airlines'}>{buttons('roomInfo')}</LinkComponent>
                </div>
            </article>
            <article>
                <Textura select='gotas-rosas-aqua' rotate="90deg" scale={'0.7'} x={0} />
                <Image src="/salas/el-otro-lado/1.avif" alt="fourthSection card" width={372} height={328} />
                <div>
                    <h3>{rooms[2].title.split('\n')[0]} <br /> {rooms[2].title.split('\n')[1]}</h3>
                    <p>
                        <span>{rooms[2].players} <FaUsers /></span>
                        <span>{rooms[2].time} <TbClock /></span>
                        <span>{cards('difficultyLabel')} <b>{rooms[2].difficulty}</b></span>
                    </p>
                    <LinkComponent href={'/recoleta/el-otro-lado'}>{buttons('roomInfo')}</LinkComponent>
                </div>
            </article>
        </div>

        <LinkComponent className="button-g" href={'/reservar'}>{t('button')}</LinkComponent>
    </section>
}
