"use client";
import Image from "next/image";
import { useState } from "react";
import { IoIosStar, IoIosStarHalf, IoIosStarOutline } from "react-icons/io";
import { Star, Textura } from ".";
import { TbClock } from "react-icons/tb";
import { FaUsers } from "react-icons/fa";

export const SalaComponent = () => {

    const [fotoSelected, setFotoSelected] = useState(1);
    const galleryVersion = "20260327";

    return (<main id="salaComponent">
        <section id="salaComponentHeader">
            <Star width={'20vh'} top={'64vh'} right={'50vw'} />
            <Star width={'10vh'} top={'19vh'} right={'9vw'} />
            <div id="salaComponentHeaderTextura">
                <Textura select={'curvas-verde-aqua'} />
            </div>
            <div id="salaComponentHeaderContent">
                <h1>OPERACIÓN <br /> MEDELLÍN</h1>
                <p>
                    <span>Hasta 8 <FaUsers size={24} /></span>
                    <span>60 min <TbClock size={24} /></span>
                    <span>Dificultad <b>8/10</b></span>
                </p>
            </div>
            <div id="salaComponentHeaderVideoContainer">

            </div>
        </section>
        
        <section id="salaComponentSecondSection">
            <div id="salaComponentSecondSectionText">
                <h3>¿Podrás contra <br /> el cartel?</h3>
                <p>La DEA tiene información clave. <br />Un cartel sigue operativo y el objetivo fue localizado. <br />
                Infiltrense, sigan las pistas y desmantelen la red criminal mas grande de la historia.</p>
                <p><b>Tienen 60 min para resolver acertijos, tomar decisiones bajo presión y capturar al el narco más buscado.</b></p>
            </div>
            <div id="salaComponentSecondSectionCards">
                <article>
                    <h3>JUGADORES</h3>
                    <ul>
                        <li>De 2 a 6 personas</li>
                        <li>Desde 11 años</li>
                        <li>Ideal para amigos, parejas, cumpleaños y empresas</li>
                        <li>No se necesita experiencia previa</li>
                    </ul>
                </article>
                <article>
                    <div>
                        <IoIosStar />
                        <IoIosStar />
                        <IoIosStar />
                        <IoIosStar />
                        <IoIosStarOutline />
                    </div>
                    <p><b>Dificultad: intermedia</b></p>
                    <p>La que dudás en elegir... y termina siendo tu favorita.</p>
                </article>
            </div>
        </section>

        <section id="salaComponentThirdSection">
            <h2>LAS FOTOS NO ALCANZAN. <br /> Tenés que vivirlo.</h2>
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
    </main>
    );
};
