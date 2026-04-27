import Image from "next/image"
import Link from "next/link";
import { FaUsers } from "react-icons/fa6";
import { TbClock } from "react-icons/tb";
import { MdOutlineRemoveRedEye } from "react-icons/md";
import { Textura } from "../../components";

export const CumpleaniosSeventhSection = () => {
    return <section id="homeFourthSection">
        <h2>los turnos <br /> vuelan</h2>
        <p>Reservá antes de que se agoten.</p>

        <div>
            <article>
                <Textura select="gotas-rosas-aqua" rotate="0deg" />
                <Image src="/home/fourthSection/card.png" alt="fourthSection card" width={372} height={328} />
                <div>
                    <h3>PARANA <br /> airlines</h3>
                    <p>
                        <span>Hasta 8 <FaUsers size={24}/></span>
                        <span>60 min <TbClock size={24}/></span>
                        <span>Dificultad <b>8/10</b></span>
                    </p>
                    <Link href={'/'}>Ver sala</Link>
                </div>
            </article>
            <article>
                <Textura select="curvas-verde-aqua" />
                <Image src="/home/fourthSection/card.png" alt="fourthSection card" width={372} height={328} />
                <div>
                    <h3>EL NARCO <br /> MÁS BUSCADO</h3>
                    <p>
                        <span>Hasta 8 <FaUsers size={24}/></span>
                        <span>60 min <TbClock size={24}/></span>
                        <span>Dificultad <b>8/10</b></span>
                    </p>
                    <Link href={'/'}>Ver sala</Link>
                </div>
            </article>
            <article>
                <Textura select='espiral-naranja-verde' rotate="90deg" scale={'0.7'} x={0} />
                <Image src="/home/fourthSection/card.png" alt="fourthSection card" width={372} height={328} />
                <div>
                    <h3>EL NARCO <br /> MÁS BUSCADO</h3>
                    <p>
                        <span>Hasta 8 <FaUsers size={24}/></span>
                        <span>60 min <TbClock size={24}/></span>
                        <span>Dificultad <b>8/10</b></span>
                    </p>
                    <Link href={'/'}>Ver sala</Link>
                </div>
            </article>
        </div>

        <Link className="button-g" href={'/'}>Ver todas<MdOutlineRemoveRedEye size={24} /></Link>
    </section>
}