"use client";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { Star, Textura, Video } from "../../components";
import { TbClock } from "react-icons/tb";
import { FaUsers } from "react-icons/fa";
import { PiMapPinFill } from "react-icons/pi";
import { MdOutlineRemoveRedEye } from "react-icons/md";
import { useIsMobile } from "../../helpers/useIsMobile";
import { useTranslatedSalas } from "../../helpers/useTranslatedSalas";
import { LinkComponent } from "../../components/LinkComponent";
import { useTranslations } from "next-intl";
import Link from "next/link";

export const ParanaAirlinesComponent = () => {
    const salas = useTranslatedSalas();
    const t = useTranslations('rooms.paranaAirlines');
    const shared = useTranslations('rooms.shared');
    const buttons = useTranslations('common.buttons');
    const cards = useTranslations('common.cards');
    const gallery = useTranslations('common.gallery');
    const playersDefault = shared.raw('playersDefault');

    const currentSalaLink = '/recoleta/parana-airlines';

     const salasRandom = useMemo(() => {
        return salas
            .filter(sala => sala.link !== currentSalaLink)
            .sort((a, b) => a.link.localeCompare(b.link))
            .slice(0, 3);
    }, [currentSalaLink, salas]);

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
                <h1>{t('title').split('\n')[0]} <br />{t('title').split('\n')[1]}</h1>
                <p>
                    <span>{t('players').replace('De ', '')} <FaUsers size={24} /></span>
                    <span>{shared('time')} <TbClock size={24} /></span>
                    <span>{cards('difficultyLabel')} <b>{t('difficulty.score')}</b></span>
                </p>
                <p>{shared('location')} <PiMapPinFill /></p>
            </div>
            <div id="salaComponentHeaderVideoContainer">
                <Video src="/salas/paranaairlines.mp4" />
            </div>
        </section>

        <section id="salaComponentSecondSection">
            <div id="salaComponentSecondSectionText">
                <div>
                    <h3>{t('hook').split('\n')[0]} <br /> {t('hook').split('\n')[1]}</h3>
                    <p>{t('description')}</p>
                </div>
                <div>
                    <Image src='/cumpleanios/reloj.png' alt='reloj' width={300} height={300} />
                    <p><b>{t('boldStory')}</b></p>
                </div>
            </div>
            <div id="salaComponentSecondSectionCards">
                <article style={{backgroundColor: '#FFB9F4'}}>
                    <h3>{shared('playersTitle')}</h3>
                    <ul>
                        <li>{t('players')}</li>
                        {playersDefault.map((item) => <li key={item}>{item}</li>)}
                    </ul>
                </article>
                <article style={{backgroundColor: '#C6EF4C'}}>
                    <p>{t('difficulty.label')} <b>{t('difficulty.bold')} <span>{t('difficulty.score')}</span></b></p>
                    <p><b>{t('difficultyNote')}</b></p>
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
            <iframe width="560" height="315" src="https://www.youtube.com/embed/myz3AiRAK-c?si=9vMGvtfF_BTLTXMv" title="YouTube video player" frameBorder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin"></iframe>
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
            <h3>{shared('ctaTitle').split('\n')[0]} {!isMobile &&<br />} {shared('ctaTitle').split('\n')[1]} {!isMobile &&<br />}{shared('ctaTitle').split('\n')[2]}</h3>
            <p>{shared('ctaSubtitle')}</p>
            
            <Link className="button-g" target="_blank" href={'https://bookeo.com/gamehouseba?type=3150M3HET4188133D9590'}>{shared('button')}</Link>
            {//<LinkComponent href={'/reservar?sala=paranaAirlines'} className="button-g">{shared('button')}</LinkComponent>
            }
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
                                <LinkComponent href={sala.link}>{buttons('roomInfo')}</LinkComponent>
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

