import Image from "next/image"
import Link from "next/link"
import { MdOutlineRemoveRedEye } from "react-icons/md"
import { LinkComponent } from "../../components/LinkComponent"

export const SedesSecondSection = () => {
    return <section id="sedesSecondSetion">
        <h2>ELEGÍ TU SEDE <span>MÁS CERCANA</span></h2>
        <div>
            <article>
                <div className="sedesSecondSectionArticleImagenContainer">
                    <Image src="/sedes/card1.png" alt="Sede1" width={600} height={800} />
                </div>
                <h3>SEDE <span>RECOLETA</span></h3>
                <LinkComponent href={'/salas/recoleta'} className="button-g">Ver salas<MdOutlineRemoveRedEye size={24} /></LinkComponent>
            </article>
            <article>
                <div className="sedesSecondSectionArticleImagenContainer">
                    <Image src="/sedes/card2.png" alt="Sede2" width={600} height={800} />
                </div>
                <h3>PRÓXI <br />MAME <br />NTE <span>NEW YORK EN BUENOS AIRES</span></h3>
                <LinkComponent href={'/salas/new-york'} className="button-g">Ver salas<MdOutlineRemoveRedEye size={24} /></LinkComponent>
            </article>
        </div>
    </section>
}