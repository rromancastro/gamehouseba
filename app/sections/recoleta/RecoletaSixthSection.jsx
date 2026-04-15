import Link from "next/link"
import { IoIosStar } from "react-icons/io"

export const RecoletaSixthSection = () => {
    return <section id="recoletaSixthSetion">
        <h2>en esta sede <br /> planificá tu visita</h2>
        <div id="recoletaInfo">
            <article>
                <h3>SEDE RECOLETA</h3>
                <div>
                    <p>
                        <span>DIRECCIÓN:</span>
                        Paraná 1022 <br />
                        Cdad. Autónoma de Buenos Aires <br />
                        C1018
                        <span>contacto:</span>
                        Teléfono: 011 15-6499-0581
                        <span>horarios:</span>
                        lunes a jueves 16-23 hs <br />
                        viernes 15-1:30 hs sábado11 -1:30hs <br />
                        domingo 13:30–23hs <br />
                        <span>salas:</span>
                        7 temáticas
                    </p>
                    <p>
                        <b><IoIosStar />4.8 (3.200 google reviews)</b>
                        <span>estacionamiento:</span>
                        Paraná 1022 <br />
                        Cdad. Autónoma de Buenos Aires <br />
                        C1018
                        <span>la ubicación:</span>
                        Lorem ipsum dolor sit amet consectetur. Tortor in tempor nibh rhoncus elementum volutpat fermentum nibh. Varius fringilla diam sit dolor viverra. Gravida lacus mi ipsum orci.
                    </p>
                </div>
                <Link href={'/'}>Ver salas</Link>
            </article>
            <div id="sixthSectionIframeContainer">
                <iframe src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3284.289789713763!2d-58.391077724899695!3d-34.59683295713345!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x95bccab929916cf3%3A0xa9a49a892eea7257!2sGAME%20HOUSE%20-%20Escape%20Room%20en%20Buenos%20Aires!5e0!3m2!1ses-419!2sar!4v1775585091415!5m2!1ses-419!2sar" allowFullScreen="" loading="lazy" referrerPolicy="no-referrer-when-downgrade"></iframe>
                <Link href={'/'}>Cómo llegar</Link>
            </div>
        </div>
    </section>
}
