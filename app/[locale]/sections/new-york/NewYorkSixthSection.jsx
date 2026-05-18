import Link from "next/link"
import { LinkComponent } from "../../components/LinkComponent"

export const NewYorkSixthSection = () => {
    return <section id="newYorkSixthSetion">
        <h2>en esta sede <br /> planificá tu visita</h2>
        <div id="newYorkInfo">
            <article>
                <h3>SEDE palermo</h3>
                <div>
                    <p>
                        <span>DIRECCIÓN:</span>
                        Av. Santa Fe 4569. <br />
                        Esquina Godoy Cruz.  <br />
                        CABA (C1018)
                        <span>contacto:</span>
                        Teléfono: 011 2463-516
                        <span>horarios:</span>
                        Lunes a jueves: 16:00 a 23:00 <br />
                        Viernes: 15:00 a 01:30 <br />
                        Sábados: 11:00 a 01:30 <br />
                        Domingos: 13:30 a 23:00 <br />
                        <span>salas:</span>
                        1 experiencia temática
                    </p>
                    <div>
                        <p>
                            <span>estacionamiento:</span>
                            Godoy Cruz 2747, C1425 <br />
                            Godoy Cruz 2750, C1425 <br />
                            <span>la ubicación:</span>
                            En Palermo, zona pacifico con acceso a todos los medios de transporte:
                        </p>
                        <ul>
                            <li>Subte D (Palermo)</li>
                            <li>Tren San Martín (Palermo)</li>
                            <li>Más de 20 líneas de colectivo</li>
                            <li>Dársena para ascenso y descenso en la puerta</li>
                        </ul>
                    </div>
                </div>
                <LinkComponent href={'/salas/new-york'}>Ver salas</LinkComponent>
            </article>
            <div id="sixthSectionIframeContainer">
                <iframe src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3284.289789713763!2d-58.391077724899695!3d-34.59683295713345!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x95bccab929916cf3%3A0xa9a49a892eea7257!2sGAME%20HOUSE%20-%20Escape%20Room%20en%20Buenos%20Aires!5e0!3m2!1ses-419!2sar!4v1775585091415!5m2!1ses-419!2sar" allowFullScreen="" loading="lazy" referrerPolicy="no-referrer-when-downgrade"></iframe>
                <Link target="_blank" href={'https://maps.app.goo.gl/AixseZxz2cQ3CHf99'}>Cómo llegar</Link>
            </div>
        </div>
    </section>
}
