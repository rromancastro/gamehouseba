"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { IoIosStar, IoIosStarHalf, IoIosStarOutline } from "react-icons/io";
import { Star } from "./Star";
import { Textura } from "./Textura";
import { TbClock } from "react-icons/tb";
import { FaUsers } from "react-icons/fa";
import { PiMapPinFill } from "react-icons/pi";
import { MdOutlineRemoveRedEye } from "react-icons/md";
import { useIsMobile } from "../helpers/useIsMobile";
import { LinkComponent } from "./LinkComponent";

export const SalaComponent = () => {

    const isMobile = useIsMobile(769);

    const [animStep, setAnimStep] = useState(1);
    useEffect(() => {
        const interval = setInterval(() => {
            setAnimStep(prev => (prev < 2 ? prev + 1 : 1));
        }, 600);

        return () => clearInterval(interval);
    }, []);

    const [fotoSelected, setFotoSelected] = useState(1);
    const galleryVersion = "20260327";

    return (<main id="salaComponent">
        <section id="salaComponentHeader">
            <Star width={isMobile ? '30px' : '17vh'} top={isMobile ? '150px' : '70vh'} right={isMobile ? '90%' : '50vw'} opacity={animStep == 1 ? 1 : 0} />
            <Star width={isMobile ? '50px' : '10vh'} top={isMobile ? '400px' : '19vh'} right={isMobile ? '4%' : '9vw'} opacity={animStep == 2 ? 1 : 0} />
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
                <p>Recoleta <PiMapPinFill /></p>
            </div>
            <div id="salaComponentHeaderVideoContainer">

            </div>
        </section>

        <section id="salaComponentSecondSection">
            <div id="salaComponentSecondSectionText">
                <div>
                    <h3>¿Tenés lo necesario para infiltrarte en el cartel más peligroso?</h3>
                    <p>La DEA tiene información clave. Un cartel sigue operativo. Infiltrense y desmantelen la red criminal más grande de la historia.</p>
                </div>
                <div>
                    <Image src='/cumpleanios/reloj.png' alt='reloj' width={300} height={300} />
                    <p><b>Tienen 60 min para resolver acertijos, tomar decisiones bajo presión y capturar al el narco más buscado.</b></p>
                </div>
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
                    <p><b>
                        <svg width="48" height="48" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M20.9945 28.5962L20.784 27.2805C20.363 24.5218 19.984 21.5934 19.6893 18.4952C19.3524 15.397 19.2261 11.832 19.2261 7.80005H29.3735C29.3735 11.832 29.2051 15.397 28.9103 18.4528C28.5735 21.5085 28.2366 24.4369 27.8156 27.2381L27.6051 28.5962H20.9945ZM19.7314 37.4663C18.763 36.8297 18.2998 35.7687 18.2998 34.2408C18.2998 31.4822 20.2788 30.0816 24.2788 30.0816C28.2788 30.0816 30.2998 31.4822 30.2998 34.2408C30.2998 35.7687 29.7945 36.8297 28.8261 37.4663C27.8156 38.103 26.2998 38.4001 24.2788 38.4001C22.1735 38.4001 20.6577 38.103 19.7314 37.4663Z" fill="#FF9869" />
                        </svg>
                        No apto cardíacos
                    </b></p>
                </article>
                <article>
                    <p>Dificultad: <b>Intermedia <span>7,5/10</span></b></p>
                    <p><b>La que dudás en elegir... y termina siendo tu favorita.</b></p>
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

        <section id="salaComponentVideoContainer">
            <Textura autoplay={false} select={'curvas-verde-aqua'} />
            <iframe width="560" height="315" src="https://www.youtube.com/embed/TLOa43GJ58c?si=riNpGqzRTRz2mdXC" title="YouTube video player" frameBorder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin"></iframe>
        </section>

        <section id="salaComponentGalery">
            <article>
                <Image src={`/recoleta/operacion-medellin/foto1.png?v=${galleryVersion}`} alt="foto 1" width={300} height={300} />
                <div>
                    <Image src={`/recoleta/operacion-medellin/foto1.png?v=${galleryVersion}`} alt="foto 1" width={300} height={300} />
                    <p>Fuiste elegido para desmantelar el cartel del narco mas buscado, y deberías llevar a cabo un operativo de alto riesgo antes que sea demasiado tarde.</p>
                </div>
            </article>
            <article>
                <div>
                    <div id="salaComponentGaleryTexturaContainer">
                        <Textura select={'curvas-verde-aqua'} />
                    </div>
                    <Image src={`/recoleta/operacion-medellin/foto1.png?v=${galleryVersion}`} alt="foto 1" width={300} height={300} />
                </div>
                <Image src={`/recoleta/operacion-medellin/foto1.png?v=${galleryVersion}`} alt="foto 1" width={300} height={300} />
            </article>
        </section>

        <section id="salaComponentLastSection">
            <h3>ESTO ES SOLO UNA {!isMobile &&<br />} parte. reservá y viví {!isMobile &&<br />}la experiencia</h3>
            <p>Si lo dejás para después, te quedás sin turno.</p>
            <LinkComponent href={'/reservar?sala=operacionMedellin'} className="button-g">Ver turnos disponibles</LinkComponent>
        </section>

        <section id="homeFourthSection">
            <h2>OTRAS SALAS <br /> RECOMENDADAS</h2>

            <div>
                <article>
                    <Textura select="gotas-rosas-aqua" rotate="0deg" />
                    <Image src="/home/fourthSection/card.png" alt="fourthSection card" width={372} height={328} />
                    <div>
                        <h3>PARANA <br /> airlines</h3>
                        <p>
                            <span>Hasta 8 <FaUsers /></span>
                            <span>60 min <TbClock /></span>
                            <span>Dificultad <b>8/10</b></span>
                        </p>
                        <LinkComponent href={'/recoleta/parana-airlines'}>Info sala</LinkComponent>
                    </div>
                </article>
                <article>
                    <Textura select="curvas-verde-aqua" />
                    <Image src="/home/fourthSection/card.png" alt="fourthSection card" width={372} height={328} />
                    <div>
                        <h3>EL NARCO <br /> MÁS BUSCADO</h3>
                        <p>
                            <span>Hasta 8 <FaUsers /></span>
                            <span>60 min <TbClock /></span>
                            <span>Dificultad <b>8/10</b></span>
                        </p>
                        <LinkComponent href={'/recoleta/operacion-medellin'}>Info sala</LinkComponent>
                    </div>
                </article>
                <article>
                    <Textura select='espiral-naranja-verde' rotate="90deg" scale={'0.7'} x={0} />
                    <Image src="/home/fourthSection/card.png" alt="fourthSection card" width={372} height={328} />
                    <div>
                        <h3>EL NARCO <br /> MÁS BUSCADO</h3>
                        <p>
                            <span>Hasta 8 <FaUsers /></span>
                            <span>60 min <TbClock /></span>
                            <span>Dificultad <b>8/10</b></span>
                        </p>
                        <LinkComponent href={'/recoleta/infiltrados-en-la-casa-blanca'}>Info sala</LinkComponent>
                    </div>
                </article>
            </div>

            <LinkComponent className="button-g" href={'/recoleta'}>Ver todas<MdOutlineRemoveRedEye size={24} /></LinkComponent>
        </section>
    </main>
    );
};
