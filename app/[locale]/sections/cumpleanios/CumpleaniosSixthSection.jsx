"use client";
import Image from "next/image";
import { useState } from "react";

export const CumpleaniosSixthSection = () => {


    const [fotoSelected, setFotoSelected] = useState(1);
    const galleryVersion = "20260327";

    return (
        <section id="empresasSixthSection">
            <h2>hechá <br /> un vistazo</h2>
            <article>
                <Image id="imagenPrincipal" src={`/cumpleanios/${fotoSelected}.png`} alt="foto 1" width={1000} height={1000} />
                <div>
                    <Image onClick={() => setFotoSelected(1)} style={{ opacity: fotoSelected == 1 ? '1' : '.5' }} src={`/cumpleanios/1.png`} alt="foto 1" width={300} height={300} />
                    <Image onClick={() => setFotoSelected(2)} style={{ opacity: fotoSelected == 2 ? '1' : '.5' }} src={`/cumpleanios/2.png`} alt="foto 1" width={300} height={300} />
                    <Image onClick={() => setFotoSelected(3)} style={{ opacity: fotoSelected == 3 ? '1' : '.5' }} src={`/cumpleanios/3.png`} alt="foto 1" width={300} height={300} />
                    <Image onClick={() => setFotoSelected(4)} style={{ opacity: fotoSelected == 4 ? '1' : '.5' }} src={`/cumpleanios/4.png`} alt="foto 1" width={300} height={300} />
                </div>
            </article>
        </section>
    );
};
