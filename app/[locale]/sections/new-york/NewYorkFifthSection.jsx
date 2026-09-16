"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { useIsMobile } from "../../helpers/useIsMobile"
import { RecoletaSalaCard } from "../recoleta/RecoletaFifthSection"

export const NewYorkFifthSection = () => {
    const t = useTranslations('newYork')
    const rooms = t.raw('rooms')
    const barberShop = useTranslations('rooms.theBarberShop')
    const isMobile = useIsMobile(769)
    const [hovered, setHovered] = useState(false)

    const salas = [
        {
            key: 'the-barber-shop',
            nombre: rooms.barberShop.title,
            cantidad: rooms.barberShop.players,
            tiempo: rooms.barberShop.time,
            imagen: '/salas/the-barber-shop/1.avif',
            link: '/new-york/the-barber-shop',
            textura: 'ondas-naranja-verde',
            button: rooms.barberShop.button,
            subtitle: barberShop('headerSubtitle'),
            available: true
        },
        {
            key: 'the-laundry',
            nombre: rooms.laundry.title,
            cantidad: rooms.laundry.players,
            tiempo: rooms.laundry.time,
            imagen: '/salas/the-laundry/1.png',
            textura: 'espiral-rosa-celeste',
            button: rooms.laundry.button,
            available: false
        }
    ]

    return <section id="newYorkFifthSection">
        <h2>{t('roomsTitle').split('\n')[0]} <br /> {t('roomsTitle').split('\n')[1]}</h2>
        <div id="newYorkFifthSectionCardsContainer">
            {salas.map(sala => <RecoletaSalaCard
                key={sala.key}
                sala={sala}
                hovered={hovered}
                setHovered={setHovered}
                isMobile={isMobile}
                roomInfo={sala.button}
                subtitle={sala.subtitle}
                available={sala.available}
            />)}
        </div>
    </section>
}
