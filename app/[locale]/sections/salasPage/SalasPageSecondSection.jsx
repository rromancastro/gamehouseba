"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { useIsMobile } from "../../helpers/useIsMobile"
import { useTranslatedSalas } from "../../helpers/useTranslatedSalas"
import { RecoletaSalaCard } from "../recoleta/RecoletaFifthSection"

export const SalasPageSecondSection = () => {
    const t = useTranslations('salasPage')
    const buttons = useTranslations('common.buttons')
    const siteLabels = useTranslations('booking.roomCard').raw('sites')
    const newYorkRooms = useTranslations('newYork.rooms').raw('barberShop')
    const recoletaRooms = useTranslatedSalas()
    const [hovered, setHovered] = useState(false)
    const isMobile = useIsMobile(769)
    const salas = [
        ...recoletaRooms,
        {
            key: 'theBarberShop',
            nombre: newYorkRooms.title,
            cantidad: newYorkRooms.players,
            tiempo: newYorkRooms.time,
            imagen: '/salas/the-barber-shop/1.avif',
            link: '/new-york/the-barber-shop',
            textura: 'ondas-naranja-verde',
            sede: 'new-york'
        }
    ]

    return <section id="salasPageSecondSection">
        <h2>{t('roomsTitle')}</h2>
        <div>
            {salas.map(sala => <RecoletaSalaCard
                key={sala.key}
                sala={sala}
                hovered={hovered}
                setHovered={setHovered}
                isMobile={isMobile}
                roomInfo={buttons('roomInfo')}
                siteLabel={siteLabels[sala.sede === 'new-york' ? 'palermo' : sala.sede]}
            />)}
        </div>
    </section>
}
