"use client"
import { FaUsers } from "react-icons/fa"
import { TbClock } from "react-icons/tb"
import salas from "../../data/salas"
import { LinkComponent } from "../../components/LinkComponent"
import { Textura } from "../../components"
import { useState } from "react"

export const RecoletaFifthSection = () => {

    const [hovered, setHovered] = useState(false)

    return <section id="recoletaFifthSection">
        <h2>cada sala <br /> un desafío</h2>
        <div id="recoletaFifthSectionCardsContainer">

            {
                salas.map((sala, index) => (
                    <article onMouseEnter={()=>setHovered(sala.nombre)} onMouseLeave={()=>setHovered(false)} key={index}>
                        <img style={{filter: hovered == sala.nombre ? 'brightness(1)' : 'brightness(.5)'}} src={sala.imagen} alt={sala.nombre || sala.title} />
                        <h3>{sala.nombre || sala.title}</h3>
                        <p>
                            <span>{sala.cantidad} <FaUsers /></span>
                            <span>{sala.tiempo} <TbClock /></span>
                            <span>Dificultad <b>{sala.dificultad}</b></span>
                        </p>
                        <LinkComponent href={sala.link}>Ver sala</LinkComponent>
                        <Textura speed={hovered == sala.nombre ? 1 : 0} select={sala.textura} />
                    </article>
                ))
            }
        </div>
    </section>
}
