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
                <Image id="imagenPrincipal" src={`/recoleta/operacion-medellin/foto${fotoSelected}.png?v=${galleryVersion}`} alt="foto 1" width={1000} height={1000} />
                <div>
                    <Image onClick={() => setFotoSelected(1)} style={{ opacity: fotoSelected == 1 ? '1' : '.5' }} src={`/recoleta/operacion-medellin/foto1.png?v=${galleryVersion}`} alt="foto 1" width={300} height={300} />
                    <Image onClick={() => setFotoSelected(2)} style={{ opacity: fotoSelected == 2 ? '1' : '.5' }} src={`/recoleta/operacion-medellin/foto2.png?v=${galleryVersion}`} alt="foto 1" width={300} height={300} />
                    <Image onClick={() => setFotoSelected(3)} style={{ opacity: fotoSelected == 3 ? '1' : '.5' }} src={`/recoleta/operacion-medellin/foto3.png?v=${galleryVersion}`} alt="foto 1" width={300} height={300} />
                    <Image onClick={() => setFotoSelected(4)} style={{ opacity: fotoSelected == 4 ? '1' : '.5' }} src={`/recoleta/operacion-medellin/foto4.png?v=${galleryVersion}`} alt="foto 1" width={300} height={300} />
                </div>
            </article>
        </section>
    );
};
