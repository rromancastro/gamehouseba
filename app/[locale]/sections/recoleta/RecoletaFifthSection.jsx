"use client"
import { RoomCardActions } from "../../components/RoomCardActions";
import Image from "next/image"
import { FaUsers } from "react-icons/fa"
import { TbClock } from "react-icons/tb"
import { Textura } from "../../components/Textura";
import { useState } from "react"
import { useInView } from "react-intersection-observer"
import { useIsMobile } from "../../helpers/useIsMobile"
import { useTranslations } from "next-intl"
import { useTranslatedSalas } from "../../helpers/useTranslatedSalas"

export const RecoletaFifthSection = () => {
    const t = useTranslations('recoleta')
    const buttons = useTranslations('common.buttons')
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
                        roomInfo={buttons('roomInfo')}
                    />
                ))
            }
        </div>
    </section>
}

export const RecoletaSalaCard = ({ hovered, isMobile, roomInfo, sala, setHovered, siteLabel, subtitle, available = true }) => {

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
        {siteLabel && <p className="salaCardSite">{siteLabel} <svg width="22" height="26" viewBox="0 0 22 26" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M18.2082 3.073C14.0429 -1.02433 7.28955 -1.02433 3.12422 3.073C2.13526 4.03918 1.34943 5.19331 0.812907 6.46755C0.276384 7.74178 0 9.11042 0 10.493C0 11.8756 0.276384 13.2442 0.812907 14.5185C1.34943 15.7927 2.13526 16.9468 3.12422 17.913L10.6656 25.333L18.2082 17.913C19.1972 16.9468 19.983 15.7927 20.5195 14.5185C21.0561 13.2442 21.3324 11.8756 21.3324 10.493C21.3324 9.11042 21.0561 7.74178 20.5195 6.46755C19.983 5.19331 19.1972 4.03918 18.2082 3.073ZM10.6656 13.9997C9.77489 13.9997 8.93889 13.653 8.30822 13.0237C7.68389 12.398 7.33325 11.5502 7.33325 10.6663C7.33325 9.78245 7.68389 8.93467 8.30822 8.309C8.93755 7.67967 9.77489 7.333 10.6656 7.333C11.5562 7.333 12.3936 7.67967 13.0229 8.309C13.6472 8.93467 13.9979 9.78245 13.9979 10.6663C13.9979 11.5502 13.6472 12.398 13.0229 13.0237C12.3936 13.653 11.5562 13.9997 10.6656 13.9997Z" fill="white" />
        </svg></p>}
        <div>
            <h3>{sala.nombre || sala.title}</h3>
            {subtitle && <span className="salaCardSubtitle">{subtitle}</span>}
            <p>
                <span>{sala.cantidad} <FaUsers /></span>
                <span>{sala.tiempo} <TbClock /></span>
            </p>
            {available ? <RoomCardActions roomKey={sala.key} href={sala.link} /> : <p className="salaCardUnavailable">{roomInfo}</p>}
        </div>
    </article>
}
