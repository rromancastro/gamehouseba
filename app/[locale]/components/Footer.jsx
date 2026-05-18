import Image from "next/image";
import Link from "next/link";
import { PiMapPinFill } from "react-icons/pi";
import { FaInstagram, FaWhatsapp } from "react-icons/fa";
import { MdMailOutline } from "react-icons/md";
import { Textura } from ".";

export const Footer = () => {
    return <footer id="footer">
        <article>
            <h3>DONDE ESTAMOS</h3>
            <p>Selecciona el lugar para ver la ubicación.</p>
            <p>
                <Link href={'https://maps.app.goo.gl/fWmcbpJ12GNTUyL56'} target="_blank">Recoleta <PiMapPinFill /></Link>
                <Link href={'https://maps.app.goo.gl/AixseZxz2cQ3CHf99'} target="_blank">Palermo <PiMapPinFill /></Link>
            </p>
        </article>

        <article>
            <Image src='/logo-colorido.png' alt="Logo" width={486} height={181} />
        </article>

        <article>
            <div>
                <h3>REDES</h3>

                <div>
                    <Link target="_blank" href={'https://www.instagram.com/gamehouseba/'}>
                        <FaInstagram />
                    </Link>
                </div>
            </div>

            <div>
                <h3>CONTACTO</h3>
                <div>
                    <Link href={'/'}>
                        <MdMailOutline />
                    </Link>
                    <Link href={'/'}>
                        <FaWhatsapp />
                    </Link>
                </div>
            </div>
                <p>hola@gamehousba.com <br />
                +54 9 11 6499-0581</p>

            <Link className="button-g" href={'/'}>Tengo una consulta</Link>
        </article>

        <article>
            <p>2026 GAME HOUSE SA © </p>

            <Image src='/logo-llave.png' alt="Logo" width={486} height={181} />

            <p>Política de Privacidad</p>
            <Textura select={'espiral-rosa-verde'} />
        </article>
    </footer>
}