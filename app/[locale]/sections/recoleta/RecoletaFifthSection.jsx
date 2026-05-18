"use client"
import { FaUsers } from "react-icons/fa"
import { TbClock } from "react-icons/tb"
import salas from "../../data/salas"
import { LinkComponent } from "../../components/LinkComponent"
import { Textura } from "../../components"
import { useState } from "react"
import { useInView } from "react-intersection-observer"
import { useIsMobile } from "../../helpers/useIsMobile"

export const RecoletaFifthSection = () => {

    const [hovered, setHovered] = useState(false)
    const isMobile = useIsMobile(769)

    return <section id="recoletaFifthSection">
        <h2>cada sala <br /> un desafío</h2>
        <div id="recoletaFifthSectionCardsContainer">

            {
                salas.map((sala, index) => (
                    <RecoletaSalaCard
                        hovered={hovered}
                        isMobile={isMobile}
                        key={index}
                        sala={sala}
                        setHovered={setHovered}
                    />
                ))
            }
        </div>
    </section>
}

const RecoletaSalaCard = ({ hovered, isMobile, sala, setHovered }) => {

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
        <img style={{ filter: isActive ? 'brightness(1)' : 'brightness(.5)' }} src={sala.imagen} alt={sala.nombre || sala.title} />
        <div>
            <h3>{sala.nombre || sala.title}</h3>
            <p>
                <span>{sala.cantidad} <FaUsers /></span>
                <span>{sala.tiempo} <TbClock /></span>
                <span>Dificultad <b>{sala.dificultad}</b></span>
            </p>
            <LinkComponent href={sala.link}>Info sala</LinkComponent>
        </div>
    </article>
}
