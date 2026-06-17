"use client"
import Image from "next/image"
import { FaUsers } from "react-icons/fa"
import { TbClock } from "react-icons/tb"
import { LinkComponent } from "../../components/LinkComponent"
import { Textura } from "../../components"
import { useState } from "react"
import { useInView } from "react-intersection-observer"
import { useIsMobile } from "../../helpers/useIsMobile"
import { useTranslations } from "next-intl"
import { useTranslatedSalas } from "../../helpers/useTranslatedSalas"

export const RecoletaFifthSection = () => {
    const t = useTranslations('recoleta')
    const buttons = useTranslations('common.buttons')
    const cards = useTranslations('common.cards')
    const salas = useTranslatedSalas()

    const [hovered, setHovered] = useState(false)
    const isMobile = useIsMobile(769)

    return <section id="recoletaFifthSection">
        <h2>{t('roomsTitle').split('\n')[0]} <br /> {t('roomsTitle').split('\n')[1]}</h2>
        <div id="recoletaFifthSectionCardsContainer">

            {
                salas.map((sala, index) => (
                    <RecoletaSalaCard
                        hovered={hovered}
                        isMobile={isMobile}
                        key={index}
                        sala={sala}
                        setHovered={setHovered}
                        difficultyLabel={cards('difficultyLabel')}
                        roomInfo={buttons('roomInfo')}
                    />
                ))
            }
        </div>
    </section>
}

const RecoletaSalaCard = ({ difficultyLabel, hovered, isMobile, roomInfo, sala, setHovered }) => {

    const { ref, inView } = useInView({
        threshold: 1,
        triggerOnce: false,
    })

    const isActive = isMobile ? inView : hovered == sala.nombre

    return <article
        ref={ref}
        onMouseEnter={() => !isMobile && setHovered(sala.nombre)}
        onMouseLeave={() => !isMobile && setHovered(false)}
    >
        <Textura speed={isActive ? 1 : 0} select={sala.textura} />
        <Image style={{ filter: isActive ? 'brightness(1)' : 'brightness(.5)' }} src={sala.imagen} alt={sala.nombre || sala.title} width={1000} height={1000} />
        <div>
            <h3>{sala.nombre || sala.title}</h3>
            <p>
                <span>{sala.cantidad} <FaUsers /></span>
                <span>{sala.tiempo} <TbClock /></span>
                <span>{difficultyLabel} <b>{sala.dificultad}</b></span>
            </p>
            <LinkComponent href={sala.link}>{roomInfo}</LinkComponent>
        </div>
    </article>
}
