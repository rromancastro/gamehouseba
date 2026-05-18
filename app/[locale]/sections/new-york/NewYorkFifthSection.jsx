"use client"
import { FaUsers } from "react-icons/fa"
import { TbClock } from "react-icons/tb"
import { LinkComponent } from "../../components/LinkComponent"
import { Textura } from "../../components"
import { useState } from "react"
import { useInView } from "react-intersection-observer"
import { useIsMobile } from "../../helpers/useIsMobile"

export const NewYorkFifthSection = () => {

    const isMobile = useIsMobile(769)
    const [hovered, setHovered] = useState(false)

    return <section id="newYorkFifthSection">
        <h2>cada sala <br /> un desafío</h2>
        <div id="newYorkFifthSectionCardsContainer">

            <NewYorkSalaCard
                hovered={hovered}
                id="the-barber-shop"
                image="/salas/the-barber-shop/1.png"
                isMobile={isMobile}
                linkText="Info sala"
                href={'/salas/new-york/the-barber-shop'}
                setHovered={setHovered}
                texture="ondas-naranja-verde"
                title={<>the <br /> barber shop</>}
            />

            <NewYorkSalaCard
                hovered={hovered}
                id="the-laundry"
                image="/salas/the-laundry/1.png"
                isMobile={isMobile}
                linkText="Próximamente"
                setHovered={setHovered}
                texture="espiral-rosa-celeste"
                title="the laundry"
                avaliable={false}
            />
        </div>
    </section>
}

const NewYorkSalaCard = ({ hovered, id, image, isMobile, linkText, href, setHovered, texture, title, avaliable = true }) => {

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
        <img style={{ filter: isActive ? 'brightness(1)' : 'brightness(.5)' }} src={image} alt={id} />
        <h3>{title}</h3>
        <p>
            <span>3 a 8 <FaUsers /></span>
            <span>60 min <TbClock /></span>
            <span>Dificultad <b>8/10</b></span>
        </p>
        <Textura speed={isActive ? 1 : 0} select={texture} />
        {avaliable ? <LinkComponent href={href}>{linkText}</LinkComponent> : <p>Próximamente</p>}
    </article>
}
