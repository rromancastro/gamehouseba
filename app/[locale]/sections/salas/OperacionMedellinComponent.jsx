"use client"
import { RoomCardActions } from "../../components/RoomCardActions";;
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { Star } from "../../components/Star";
import { Textura } from "../../components/Textura";
import { Video } from "../../components/Video";
import { TbClock } from "react-icons/tb";
import { FaUsers } from "react-icons/fa";
import { PiMapPinFill } from "react-icons/pi";
import { MdOutlineRemoveRedEye } from "react-icons/md";
import { useIsMobile } from "../../helpers/useIsMobile";
import { useTranslatedSalas } from "../../helpers/useTranslatedSalas";
import { LinkComponent } from "../../components/LinkComponent";
import { useTranslations } from "next-intl";

export const OperacionMedellinComponent = () => {
    const salas = useTranslatedSalas();
    const t = useTranslations('rooms.operacionMedellin');
    const shared = useTranslations('rooms.shared');
    const buttons = useTranslations('common.buttons');
    const cards = useTranslations('common.cards');
    const gallery = useTranslations('common.gallery');
    const playersDefault = shared.raw('playersDefault');

    const currentSalaLink = '/recoleta/operacion-medellin';

    const salasRandom = useMemo(() => {
        return salas
            .filter(sala => sala.link !== currentSalaLink)
            .sort((a, b) => a.link.localeCompare(b.link))
            .slice(0, 3);
    }, [currentSalaLink, salas]);

    const textura = 'curvas-verde-aqua';
    const imgRuta = 'operacion-medellin';

    const isMobile = useIsMobile(769);

    const [animStep, setAnimStep] = useState(1);
    useEffect(() => {
        const interval = setInterval(() => {
            setAnimStep(prev => (prev < 2 ? prev + 1 : 1));
        }, 600);

        return () => clearInterval(interval);
    }, []);

    const [fotoSelected, setFotoSelected] = useState(2);
    const galleryVersion = "20260327";

    return (<main id="salaComponent">
        <span className="skipTarget" id="main-content" tabIndex={-1} />
        <header id="salaComponentHeader">
            <Star width={isMobile ? '30px' : '17vh'} top={isMobile ? '150px' : '70vh'} right={isMobile ? '90%' : '50vw'} opacity={animStep == 1 ? 1 : 0} />
            <Star width={isMobile ? '50px' : '10vh'} top={isMobile ? '400px' : '19vh'} right={isMobile ? '4%' : '9vw'} opacity={animStep == 2 ? 1 : 0} />
            <div id="salaComponentHeaderTextura">
                <Textura select={textura} />
            </div>
            <div id="salaComponentHeaderContent">
                <h1>{t('title').split('\n')[0]} <br /> {t('title').split('\n')[1]}</h1>
                <p>
                    <span>{t('players').replace('De ', '')} <FaUsers size={24} /></span>
                    <span>{shared('time')} <TbClock size={24} /></span>
                </p>
                <p>{shared('location')} <PiMapPinFill /></p>
            </div>
            <div id="salaComponentHeaderVideoContainer">
                <Video src="/salas/operacionmedellin.mp4" />
            </div>
        </header>

        <section id="salaComponentSecondSection">
            <div>
                <h2>{t('hook')}</h2>
                <p>{t('description')}</p>
            </div>

            <div>
                <article>
                    <Image src='/cumpleanios/reloj.png' alt={shared('clockAlt')} width={300} height={300} />

                    <p>{t('boldStory')}</p>
                </article>
                <article>
                    <h3>{shared('playersTitle')}</h3>
                    <p>
                        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M8 16C12.4183 16 16 12.4183 16 8.00001C16 3.58173 12.4183 0 8 0C3.58172 0 0 3.58173 0 8.00001C0 12.4183 3.58172 16 8 16Z" fill="url(#room-info-bullet-1)" />
                            <defs>
                                <radialGradient id="room-info-bullet-1" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(6 5) rotate(50.7106) scale(7.10634)">
                                    <stop stopColor="#FFB9F4" />
                                    <stop offset="1" stopColor="#0084FA" />
                                </radialGradient>
                            </defs>
                        </svg>
                        {shared('playerCount', { players: t('players') })}
                    </p>
                    <p>
                        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M8 16C12.4183 16 16 12.4183 16 8.00001C16 3.58173 12.4183 0 8 0C3.58172 0 0 3.58173 0 8.00001C0 12.4183 3.58172 16 8 16Z" fill="url(#room-info-bullet-2)" />
                            <defs>
                                <radialGradient id="room-info-bullet-2" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(6 5) rotate(50.7106) scale(7.10634)">
                                    <stop stopColor="#FFB9F4" />
                                    <stop offset="1" stopColor="#0084FA" />
                                </radialGradient>
                            </defs>
                        </svg>
                        {shared('ageLabel')} {t.has('age') ? t('age') : playersDefault[0]}
                    </p>
                    <p>
                        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M8 16C12.4183 16 16 12.4183 16 8.00001C16 3.58173 12.4183 0 8 0C3.58172 0 0 3.58173 0 8.00001C0 12.4183 3.58172 16 8 16Z" fill="url(#room-info-bullet-3)" />
                            <defs>
                                <radialGradient id="room-info-bullet-3" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(6 5) rotate(50.7106) scale(7.10634)">
                                    <stop stopColor="#FFB9F4" />
                                    <stop offset="1" stopColor="#0084FA" />
                                </radialGradient>
                            </defs>
                        </svg>
                        {shared('experienceLabel')} {playersDefault[2]}
                    </p>
                    <p>
                        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M8 16C12.4183 16 16 12.4183 16 8.00001C16 3.58173 12.4183 0 8 0C3.58172 0 0 3.58173 0 8.00001C0 12.4183 3.58172 16 8 16Z" fill="url(#room-info-bullet-4)" />
                            <defs>
                                <radialGradient id="room-info-bullet-4" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(6 5) rotate(50.7106) scale(7.10634)">
                                    <stop stopColor="#FFB9F4" />
                                    <stop offset="1" stopColor="#0084FA" />
                                </radialGradient>
                            </defs>
                        </svg>
                        {playersDefault[1]}
                    </p>
                    {t.has('warning') && <span>
                        <svg aria-hidden="true" width="12" height="31" viewBox="0 0 12 31" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M2.69474 20.7961L2.48421 19.4804C2.06316 16.7218 1.68421 13.7933 1.38947 10.6951C1.05263 7.59695 0.926316 4.0319 0.926316 0H11.0737C11.0737 4.0319 10.9053 7.59695 10.6105 10.6527C10.2737 13.7085 9.93684 16.6369 9.51579 19.438L9.30526 20.7961H2.69474ZM1.43158 29.6663C0.463158 29.0297 0 27.9687 0 26.4408C0 23.6821 1.97895 22.2816 5.97895 22.2816C9.97895 22.2816 12 23.6821 12 26.4408C12 27.9687 11.4947 29.0297 10.5263 29.6663C9.51579 30.3029 8 30.6 5.97895 30.6C3.87368 30.6 2.35789 30.3029 1.43158 29.6663Z" fill="#FFC107" />
                        </svg>
                        {t('warning')}
                    </span>}
                </article>
            </div>
        </section>

        <section id="salaComponentThirdSection">
            <h2>{shared('galleryTitle').split('\n')[0]} <br /> {shared('galleryTitle').split('\n')[1]}</h2>
            <article>
                <Image id="imagenPrincipal" src={`/salas/${imgRuta}/${fotoSelected}.avif`} alt={gallery('alt')} width={1000} height={1000} />
                <div>
                    <Image onClick={() => setFotoSelected(2)} style={{ opacity: fotoSelected == 2 ? '1' : '.5' }} src={`/salas/${imgRuta}/2.avif`} alt={gallery('alt')} width={300} height={300} />
                    <Image onClick={() => setFotoSelected(3)} style={{ opacity: fotoSelected == 3 ? '1' : '.5' }} src={`/salas/${imgRuta}/3.avif`} alt={gallery('alt')} width={300} height={300} />
                    <Image onClick={() => setFotoSelected(4)} style={{ opacity: fotoSelected == 4 ? '1' : '.5' }} src={`/salas/${imgRuta}/4.avif`} alt={gallery('alt')} width={300} height={300} />
                    <Image onClick={() => setFotoSelected(5)} style={{ opacity: fotoSelected == 5 ? '1' : '.5' }} src={`/salas/${imgRuta}/5.avif`} alt={gallery('alt')} width={300} height={300} />
                </div>
            </article>
        </section>

        <section id="salaComponentVideoContainer">
            <Textura autoplay={false} select={textura} />
            <iframe width="560" height="315" src="https://www.youtube.com/embed/TLOa43GJ58c?si=riNpGqzRTRz2mdXC" title="YouTube video player" frameBorder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin"></iframe>
        </section>

        <section id="salaComponentGalery">
            <article>
                <Image src={`/salas/${imgRuta}/6.avif`} alt={gallery('alt')} width={300} height={300} />
                <div>
                    <Image src={`/salas/${imgRuta}/7.avif`} alt={gallery('alt')} width={300} height={300} />
                    <p>{t('galleryText')}</p>
                </div>
            </article>
            <article>
                <div>
                    <div id="salaComponentGaleryTexturaContainer">
                        <Textura select={textura} />
                    </div>
                    <Image src={`/salas/${imgRuta}/8.avif`} alt={gallery('alt')} width={300} height={300} />
                </div>
                <Image src={`/salas/${imgRuta}/9.avif`} alt={gallery('alt')} width={300} height={300} />
            </article>
        </section>

        <section id="salaComponentLastSection">
            <h3>{shared('ctaTitle').split('\n')[0]} {!isMobile && <br />} {shared('ctaTitle').split('\n')[1]} {!isMobile && <br />}{shared('ctaTitle').split('\n')[2]}</h3>
            <p>{shared('ctaSubtitle')}</p>

            <LinkComponent href={'/reservar?sala=operacionMedellin'} className="button-g">{shared('button')}</LinkComponent>
        </section>

        <section id="homeFourthSection">
            <h2>{shared('recommendedTitle').split('\n')[0]} <br /> {shared('recommendedTitle').split('\n')[1]}</h2>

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
                                    <span>{cards('difficultyLabel')} <b>{sala.dificultad}</b></span>
                                </p>
                                <RoomCardActions roomKey={sala.key} href={sala.link} />
                            </div>
                        </article>
                    ))
                }
            </div>

            <LinkComponent className="button-g" href={'/recoleta'}>{buttons('viewAll')}<MdOutlineRemoveRedEye size={24} /></LinkComponent>
        </section>
    </main>
    );
};

