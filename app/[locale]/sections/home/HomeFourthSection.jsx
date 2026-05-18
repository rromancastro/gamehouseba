import Image from "next/image"
import { FaUsers } from "react-icons/fa6";
import { TbClock } from "react-icons/tb";
import { MdOutlineRemoveRedEye } from "react-icons/md";
import { Textura } from "../../components";
import { LinkComponent } from "../../components/LinkComponent";

export const HomeFourthSection = () => {
    return <section id="homeFourthSection">
        <h2>LOS TURNOS VUELAN</h2>
        <p>Reservá antes de que se agoten.</p>

        <div>
            <article>
                <Textura select="gotas-rosa-verde" />
                <Image src="/salas/parana-airlines/1.png" alt="fourthSection card" width={372} height={328} />
                <div>
                    <h3>PARANA <br /> airlines</h3>
                    <p>
                        <span>3 a 6 <FaUsers /></span>
                        <span>60 min <TbClock /></span>
                        <span>Dificultad <b>9/10</b></span>
                    </p>
                    <LinkComponent href={'/salas/recoleta/parana-airlines'}>Info sala</LinkComponent>
                </div>
            </article>
            <article>
                <Textura select="curvas-verde-aqua" />
                <Image src="/salas/operacion-medellin/1.png" alt="fourthSection card" width={372} height={328} />
                <div>
                    <h3>operación <br /> medellin</h3>
                    <p>
                        <span>2 a 6 <FaUsers /></span>
                        <span>60 min <TbClock /></span>
                        <span>Dificultad <b>7,5/10</b></span>
                    </p>
                    <LinkComponent href={'/salas/recoleta/operacion-medellin'}>Info sala</LinkComponent>
                </div>
            </article>
            <article>
                <Textura select='gotas-rosas-aqua' rotate="90deg" scale={'0.7'} x={0} />
                <Image src="/salas/el-otro-lado/1.png" alt="fourthSection card" width={372} height={328} />
                <div>
                    <h3>EL <br /> otro lado</h3>
                    <p>
                        <span>2 a 8 <FaUsers /></span>
                        <span>60 min <TbClock /></span>
                        <span>Dificultad <b>6/10</b></span>
                    </p>
                    <LinkComponent href={'/salas/recoleta/el-otro-lado'}>Info sala</LinkComponent>
                </div>
            </article>
        </div>

        <LinkComponent className="button-g" href={'/salas/recoleta'}>Ver todas<MdOutlineRemoveRedEye size={24} /></LinkComponent>
    </section>
}
