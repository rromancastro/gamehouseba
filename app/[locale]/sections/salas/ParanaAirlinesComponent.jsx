"use client";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { Star, Textura, Video } from "../../components";
import { TbClock } from "react-icons/tb";
import { FaUsers } from "react-icons/fa";
import Link from "next/link";
import { PiMapPinFill } from "react-icons/pi";
import { MdOutlineRemoveRedEye } from "react-icons/md";
import { useIsMobile } from "../../helpers/useIsMobile";
import salas from "../../data/salas.js";
import { LinkComponent } from "../../components/LinkComponent";

export const ParanaAirlinesComponent = () => {

    const currentSalaLink = '/salas/recoleta/parana-airlines';

     const salasRandom = useMemo(() => {
        return salas
            .filter(sala => sala.link !== currentSalaLink)
            .sort(() => Math.random() - 0.5)
            .slice(0, 3);
    }, [currentSalaLink]);

    const textura = 'gotas-rosa-verde';
    const imgRuta = 'parana-airlines';
    


    const isMobile = useIsMobile(769);

    const [animStep, setAnimStep] = useState(1);
    useEffect(() => {
        const interval = setInterval(() => {
            setAnimStep(prev => (prev < 2 ? prev + 1 : 1));
        }, 600);

        return () => clearInterval(interval);
    }, []);

    const [fotoSelected, setFotoSelected] = useState(2);

    return (<main id="salaComponent">
        <section id="salaComponentHeader">
            <Star width={isMobile ? '30px' : '17vh'} top={isMobile ? '150px' : '70vh'} right={isMobile ? '90%' : '50vw'} opacity={animStep == 1 ? 1 : 0} />
            <Star width={isMobile ? '50px' : '10vh'} top={isMobile ? '400px' : '19vh'} right={isMobile ? '4%' : '9vw'} opacity={animStep == 2 ? 1 : 0} />
            <div id="salaComponentHeaderTextura">
                <Textura select={textura} />
            </div>
            <div id="salaComponentHeaderContent">
                <h1>paraná <br />airlines</h1>
                <p>
                    <span>3 a 6 <FaUsers size={24} /></span>
                    <span>60 min <TbClock size={24} /></span>
                    <span>Dificultad <b>9/10</b></span>
                </p>
                <p>Recoleta <PiMapPinFill /></p>
            </div>
            <div id="salaComponentHeaderVideoContainer">
                <Video src="/salas/paranaairlines.mp4" />
            </div>
        </section>

        <section id="salaComponentSecondSection">
            <div id="salaComponentSecondSectionText">
                <div>
                    <h3>¿Podés tomar el <br /> control antes del impacto final?</h3>
                    <p>El despegue marcó el inicio del fin. No hay piloto. No hay tripulación. El avión está fuera de control.</p>
                </div>
                <div>
                    <Image src='/cumpleanios/reloj.png' alt='reloj' width={300} height={300} />
                    <p><b>Entraron buscando respuestas. Despertaron algo que no debían. En el pueblo empezaron a pasar cosas extrañas. Ahora El Otro Lado ya no piensa soltarlos.</b></p>
                </div>
            </div>
            <div id="salaComponentSecondSectionCards">
                <article style={{backgroundColor: '#FFB9F4'}}>
                    <h3>JUGADORES</h3>
                    <ul>
                        <li>De 3 a 6 personas</li>
                        <li>Desde 9 años (acompañados)</li>
                        <li>Ideal para amigos, parejas, cumpleaños y empresas</li>
                        <li>No se necesita experiencia previa</li>
                    </ul>
                </article>
                <article style={{backgroundColor: '#C6EF4C'}}>
                    <p>Dificultad: <b>Avanzada <span>9/10</span></b></p>
                    <p><b>Una de las salas más desafiantes. No es para cualquiera.</b></p>
                </article>
            </div>
        </section>

        <section id="salaComponentThirdSection">
            <h2>LAS FOTOS NO ALCANZAN. <br /> Tenés que vivirlo.</h2>
            <article>
                <Image id="imagenPrincipal" src={`/salas/${imgRuta}/${fotoSelected}.png`} alt="foto 1" width={1000} height={1000} />
                <div>
                    <Image onClick={() => setFotoSelected(2)} style={{ opacity: fotoSelected == 2 ? '1' : '.5' }} src={`/salas/${imgRuta}/2.png`} alt="foto 1" width={300} height={300} />
                    <Image onClick={() => setFotoSelected(3)} style={{ opacity: fotoSelected == 3 ? '1' : '.5' }} src={`/salas/${imgRuta}/3.png`} alt="foto 1" width={300} height={300} />
                    <Image onClick={() => setFotoSelected(4)} style={{ opacity: fotoSelected == 4 ? '1' : '.5' }} src={`/salas/${imgRuta}/4.png`} alt="foto 1" width={300} height={300} />
                    <Image onClick={() => setFotoSelected(5)} style={{ opacity: fotoSelected == 5 ? '1' : '.5' }} src={`/salas/${imgRuta}/5.png`} alt="foto 1" width={300} height={300} />
                </div>
            </article>
        </section>

        <section id="salaComponentVideoContainer">
            <Textura autoplay={false} select={textura} />
            <iframe width="560" height="315" src="https://www.youtube.com/embed/myz3AiRAK-c?si=9vMGvtfF_BTLTXMv" title="YouTube video player" frameBorder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin"></iframe>
        </section>

        <section id="salaComponentGalery">
            <article>
                <Image src={`/salas/${imgRuta}/6.png`} alt="foto 1" width={300} height={300} />
                <div>
                    <Image src={`/salas/${imgRuta}/7.png`} alt="foto 1" width={300} height={300} />
                    <p>La tensión crece en cada rincón y nada es lo que parece. El tiempo corre… y la noche no espera.</p>
                </div>
            </article>
            <article>
                <div>
                    <div id="salaComponentGaleryTexturaContainer">
                        <Textura select={textura} />
                    </div>
                    <Image src={`/salas/${imgRuta}/8.png`} alt="foto 1" width={300} height={300} />
                </div>
                <Image src={`/salas/${imgRuta}/9.png`} alt="foto 1" width={300} height={300} />
            </article>
        </section>

        <section id="salaComponentLastSection">
            <h3>ESTO ES SOLO UNA {!isMobile &&<br />} parte. reservá y viví {!isMobile &&<br />}la experiencia</h3>
            <p>Si lo dejás para después, te quedás sin turno.</p>
            <Link href={'/'} className="button-g">Ver turnos disponibles</Link>
        </section>

        <section id="homeFourthSection">
            <h2>OTRAS SALAS <br /> RECOMENDADAS</h2>

            <div>
                {
                    salasRandom.map(sala => (
                        <article key={sala.nombre}>
                            <Textura select={sala.textura} rotate="0deg" />
                            <Image src={sala.imagen} alt="fourthSection card" width={372} height={328} />
                            <div>
                                <h3>{sala.nombre}</h3>
                                <p>
                                    <span>{sala.cantidad} <FaUsers /></span>
                                    <span>{sala.tiempo} <TbClock /></span>
                                    <span>Dificultad <b>{sala.dificultad}</b></span>
                                </p>
                                <LinkComponent href={sala.link}>Info sala</LinkComponent>
                            </div>
                        </article>
                    ))
                }
            </div>

            <LinkComponent className="button-g" href={'/salas/recoleta'}>Ver todas<MdOutlineRemoveRedEye size={24} /></LinkComponent>
        </section>
    </main>
    );
};
