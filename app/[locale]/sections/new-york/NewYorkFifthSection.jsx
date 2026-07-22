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

export const NewYorkFifthSection = () => {
    const t = useTranslations('newYork')
    const rooms = t.raw('rooms')

    const isMobile = useIsMobile(769)
    const [hovered, setHovered] = useState(false)

    return <section id="newYorkFifthSection">
        <h2>{t('roomsTitle').split('\n')[0]} <br /> {t('roomsTitle').split('\n')[1]}</h2>
        <div id="newYorkFifthSectionCardsContainer">

            <NewYorkSalaCard
                hovered={hovered}
                id="the-barber-shop"
                image="/salas/the-barber-shop/1.avif"
                isMobile={isMobile}
                linkText={rooms.barberShop.button}
                href={'/new-york/the-barber-shop'}
                players={rooms.barberShop.players}
                time={rooms.barberShop.time}
                difficulty={rooms.barberShop.difficulty}
                setHovered={setHovered}
                texture="ondas-naranja-verde"
                title={<>{rooms.barberShop.title.split('\n')[0]} <br /> {rooms.barberShop.title.split('\n')[1]}</>}
            />

            <NewYorkSalaCard
                hovered={hovered}
                id="the-laundry"
                image="/salas/the-laundry/1.png"
                isMobile={isMobile}
                linkText={rooms.laundry.button}
                players={rooms.laundry.players}
                time={rooms.laundry.time}
                difficulty={rooms.laundry.difficulty}
                setHovered={setHovered}
                texture="espiral-rosa-celeste"
                title={rooms.laundry.title}
                avaliable={false}
            />
        </div>
    </section>
}

const NewYorkSalaCard = ({ difficulty, hovered, id, image, isMobile, linkText, href, players, setHovered, texture, time, title, avaliable = true }) => {
    const cards = useTranslations('common.cards')
    const theBarberShop = useTranslations('rooms.theBarberShop')

    const { ref, inView } = useInView({
        threshold: 1,
        triggerOnce: false,
    })

    const isActive = isMobile ? inView : hovered === id

    return <article
        ref={ref}
        onMouseEnter={() => !isMobile && setHovered(id)}
        onMouseLeave={() => !isMobile && setHovered(false)}
    >
        <Image style={{ filter: isActive ? 'brightness(1)' : 'brightness(.5)' }} src={image} alt={id} width={1000} height={1000} />
        <h3>{title}</h3>
        {
            id === 'the-barber-shop' && <span>{theBarberShop('headerSubtitle')}</span>
        }
        <p>
            <span>{players} <FaUsers /></span>
            <span>{time} <TbClock /></span>
            <span>{cards('difficultyLabel')} <b>{difficulty}</b></span>
        </p>
        <Textura speed={isActive ? 1 : 0} select={texture} />
        {avaliable ? <LinkComponent href={href}>{linkText}</LinkComponent> : <p>{linkText}</p>}
    </article>
}
