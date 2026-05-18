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

export const ElGuardianDeLaNocheComponent = () => {

    const currentSalaLink = '/salas/recoleta/el-guardian-de-la-noche';

     const salasRandom = useMemo(() => {
        return salas
            .filter(sala => sala.link !== currentSalaLink)
            .sort(() => Math.random() - 0.5)
            .slice(0, 3);
    }, [currentSalaLink]);

    const textura = 'ondas-naranja-verde';
    const imgRuta = 'guardian';
    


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
                <h1>el guardián <br />de la noche</h1>
                <p>
                    <span>3 a 6 <FaUsers size={24} /></span>
                    <span>60 min <TbClock size={24} /></span>
                    <span>Dificultad <b>8,5/10</b></span>
                </p>
                <p>Recoleta <PiMapPinFill /></p>
            </div>
            <div id="salaComponentHeaderVideoContainer">
                <Video src="/salas/elguardiandelanoche.mp4" />
            </div>
        </section>

        <section id="salaComponentSecondSection">
            <div id="salaComponentSecondSectionText">
                <div>
                    <h3>¿Vas a salvar la <br /> mansión… o caer en la oscuridad?</h3>
                    <p>La fiesta de gala fue solo el comienzo. Un villano tomó la mansión y todo quedó a oscuras. El Guardián necesita tu ayuda.</p>
                </div>
                <div>
                    <Image src='/cumpleanios/reloj.png' alt='reloj' width={300} height={300} />
                    <p><b>Entraron buscando respuestas. Despertaron algo que no debían. En el pueblo empezaron a pasar cosas extrañas. Ahora El Otro Lado ya no piensa soltarlos.</b></p>
                </div>
            </div>
            <div id="salaComponentSecondSectionCards">
                <article style={{backgroundColor: '#FF9869'}}>
                    <h3>JUGADORES</h3>
                    <ul>
                        <li>De 3 a 6 personas</li>
                        <li>Desde 9 años (acompañados)</li>
                        <li>Ideal para amigos, parejas, cumpleaños y empresas</li>
                        <li>No se necesita experiencia previa</li>
                    </ul>
                    <p><b>
                        <svg width="48" height="48" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path style={{fill: '#C6EF4C'}} d="M20.9945 28.5962L20.784 27.2805C20.363 24.5218 19.984 21.5934 19.6893 18.4952C19.3524 15.397 19.2261 11.832 19.2261 7.80005H29.3735C29.3735 11.832 29.2051 15.397 28.9103 18.4528C28.5735 21.5085 28.2366 24.4369 27.8156 27.2381L27.6051 28.5962H20.9945ZM19.7314 37.4663C18.763 36.8297 18.2998 35.7687 18.2998 34.2408C18.2998 31.4822 20.2788 30.0816 24.2788 30.0816C28.2788 30.0816 30.2998 31.4822 30.2998 34.2408C30.2998 35.7687 29.7945 36.8297 28.8261 37.4663C27.8156 38.103 26.2998 38.4001 24.2788 38.4001C22.1735 38.4001 20.6577 38.103 19.7314 37.4663Z" fill="#FF9869" />
                        </svg>
                        Requiere destreza física
                    </b></p>
                </article>
                <article style={{backgroundColor: '#C6EF4C'}}>
                    <p>Dificultad: <b>Avanzada <span>8,5/10</span></b></p>
                    <p><b>La favorita de todos. Acción, tensión y adrenalina real.</b></p>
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
            <iframe width="560" height="315" src="https://www.youtube.com/embed/AsU7V9-WgtU?si=xZCe_xcj_Xy3WRlD" title="YouTube video player" frameBorder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin"></iframe>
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
