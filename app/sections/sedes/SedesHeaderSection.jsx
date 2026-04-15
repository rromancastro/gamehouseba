import { Textura } from "@/app/components"
import Link from "next/link"

export const SedesHeaderSection = () => {
    return <section id="sedesHeaderSetion">
        <div>
            <Textura select={"ondas-naranja-celeste"} rotate="0deg" />
            <h1>la experiencia que <br />todos quieren vivir <br /> en BUENOS AIRES</h1>
            <p>Y después volver a jugar.</p>
            <Link href={'/'} className="button-g">Ver turnos disponibles</Link>
        </div>
        <article></article>
    </section>
}