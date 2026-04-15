import Link from "next/link"
import { FaUsers } from "react-icons/fa"
import { TbClock } from "react-icons/tb"
import { IoIosStarOutline, IoIosStar , IoIosStarHalf} from "react-icons/io";

export const RecoletaFifthSection = () => {
    return <section id="recoletaFifthSection">
        <h2>cada sala <br /> un desafío</h2>
        <div id="recoletaFifthSectionCardsContainer">
            <article>
                <img src="/home/fourthSection/card.png " alt="" />
                <h3>operación <br /> medellín</h3>
                <p>
                    <span>Hasta 8 <FaUsers size={24} /></span>
                    <span>60 min <TbClock size={24} /></span>
                    <span>Dificultad <b>8/10</b></span>
                </p>
                <Link href={'/'}>Ver sala</Link>
            </article>
            
            <article>
                <img src="/home/fourthSection/card.png " alt="" />
                <h3>operación <br /> medellín</h3>
                <p>
                    <span>Hasta 8 <FaUsers size={24} /></span>
                    <span>60 min <TbClock size={24} /></span>
                    <span>Dificultad <b>8/10</b></span>
                </p>
                <Link href={'/'}>Ver sala</Link>
            </article>
        </div>
    </section>
}
