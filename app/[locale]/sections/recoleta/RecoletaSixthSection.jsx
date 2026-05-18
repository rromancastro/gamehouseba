import Link from "next/link"
import { IoIosStar } from "react-icons/io"
import { LinkComponent } from "../../components/LinkComponent"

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
                        Entre Santa Fe y Marcelo T. <br />
                        CABA (C1018)
                        <span>contacto:</span>
                        Teléfono: 011 15-6499-0581
                        <span>horarios:</span>
                        Lunes a jueves: 16:00 a 23:00 <br />
                        Viernes: 15:00 a 01:30 <br />
                        Sábados: 11:00 a 01:30 <br />
                        Domingos: 13:30 a 23:00 <br />
                        <span>salas:</span>
                        7 experiencias temáticas
                    </p>
                    <p>
                        <span>estacionamiento:</span>
                        Marcelo T. de Alvear 1566 <br />
                        A pocos metros de la sede <br />
                        <span>la ubicación:</span>
                        En el corazón de Recoleta, con fácil acceso y múltiples medios de transporte.
                    </p>
                </div>
                <LinkComponent href={'/salas/recoleta'}>Ver salas</LinkComponent>
            </article>
            <div id="sixthSectionIframeContainer">
                <iframe src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3284.289789713763!2d-58.391077724899695!3d-34.59683295713345!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x95bccab929916cf3%3A0xa9a49a892eea7257!2sGAME%20HOUSE%20-%20Escape%20Room%20en%20Buenos%20Aires!5e0!3m2!1ses-419!2sar!4v1775585091415!5m2!1ses-419!2sar" allowFullScreen="" loading="lazy" referrerPolicy="no-referrer-when-downgrade"></iframe>
                <Link href={'/'}>Cómo llegar</Link>
            </div>
        </div>
    </section>
}
