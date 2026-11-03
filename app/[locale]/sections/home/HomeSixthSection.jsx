"use client";
import { SixthSectionCard } from "../../components/SixthSectionCard";
import { motion, useScroll, useTransform } from "framer-motion";
import { useRef, useState } from "react";
import { useIsMobile } from "../../helpers/useIsMobile";
import { GoDot, GoDotFill } from "react-icons/go";
import { IoIosArrowBack, IoIosArrowForward } from "react-icons/io";
import { useTranslations } from "next-intl";

export const HomeSixthSection = () => {
    const t = useTranslations('common.reviews');
    const reviews = t.raw('items');

    const [carouselPosition, setCarouselPosition] = useState(4);

    const isMobile = useIsMobile(1252);

    const ref = useRef(null);

    const { scrollYProgress } = useScroll({
        target: ref,
        offset: ["start end", "end start"]
    });

    const textOpacity = useTransform(scrollYProgress, [0.56, 0.57], [0, 1]);

    const card1X = useTransform(scrollYProgress, [0.10, 0.15], ['calc(-45vw + 80px)', 'calc(0vw + 0px)']);
    const card1Y = useTransform(scrollYProgress, [0.10, 0.15], ['calc(30vh + -80px)', 'calc(0vh + 0px)']);
    const card1Scale = useTransform(scrollYProgress, [0.15, 0.20], [160 / 360, 1]);
    const card1Opacity = useTransform(scrollYProgress, [0.2, 0.25], [0, 1]);

    const card2X = useTransform(scrollYProgress, [0.20, 0.25], ['calc(45vw + -80px)', 'calc(0vw + 0px)']);
    const card2Y = useTransform(scrollYProgress, [0.20, 0.25], ['calc(-10vh + -80px)', 'calc(0vh + 0px)']);
    const card2Scale = useTransform(scrollYProgress, [0.25, 0.30], [160 / 360, 1]);
    const card2Opacity = useTransform(scrollYProgress, [0.3, 0.35], [0, 1]);

    const card3X = useTransform(scrollYProgress, [0.30, 0.35], ['calc(-42vw + 80px)', 'calc(0vw + 0px)']);
    const card3Y = useTransform(scrollYProgress, [0.30, 0.35], ['calc(-20vh + -80px)', 'calc(0vh + 0px)']);
    const card3Scale = useTransform(scrollYProgress, [0.35, 0.40], [160 / 360, 1]);
    const card3Opacity = useTransform(scrollYProgress, [0.4, 0.45], [0, 1]);

    const card4X = useTransform(scrollYProgress, [0.40, 0.45], ['calc(45vw + -80px)', 'calc(0vw + 0px)']);
    const card4Y = useTransform(scrollYProgress, [0.40, 0.45], ['calc(32vh + -80px)', 'calc(0vh + 0px)']);
    const card4Scale = useTransform(scrollYProgress, [0.45, 0.50], [160 / 360, 1]);
    const card4Opacity = useTransform(scrollYProgress, [0.5, 0.55], [0, 1]);

    const card5X = useTransform(scrollYProgress, [0.50, 0.55], ['calc(-2vw + 80px)', 'calc(0vw + 0px)']);
    const card5Y = useTransform(scrollYProgress, [0.50, 0.55], ['calc(-30vh + -80px)', 'calc(0vh + 0px)']);
    const card5Scale = useTransform(scrollYProgress, [0.55, .57], [160 / 360, 1]);
    const card5Opacity = useTransform(scrollYProgress, [0.56, 0.57], [0, 1]);

    const nextPosition = () => {
        if (carouselPosition != 7) {
            setCarouselPosition(carouselPosition + 1);
        }
    }

    const prevPosition = () => {
        if (carouselPosition != 1) {
            setCarouselPosition(carouselPosition - 1);
        }
    }
    return <>
        {!isMobile ? <section ref={ref} id="homeSixthSection">
            <div id="homeSixthSectionContent">
                <motion.div style={{ opacity: textOpacity }} id="homeSixthSectionContentText">
                    <h2>{t('titleDesktop.normal')} <span>{t('titleDesktop.highlight')}</span></h2>
                    <p>{t('subtitle')}</p>
                </motion.div>
                <SixthSectionCard
                    right="48%"
                    top="80%"
                    x={card5X}
                    y={card5Y}
                    width={360}
                    scale={card5Scale}
                    opacity={card5Opacity}
                    position="absolute"
                    bgColor={'#C6EF4C'}
                    bRadius='0'
                    name={reviews[0].name}
                    imageUrl={"M"}
                    imageBgColor={'#F8773D'}
                    userDesc={reviews[0].description}
                    reviewTime={reviews[0].time}
                    reviewStatus={reviews[0].status}
                    opinion={reviews[0].opinion} />
                <SixthSectionCard
                    left="5%"
                    top="18%"
                    x={card4X}
                    y={card4Y}
                    width={360}
                    scale={card4Scale}
                    opacity={card4Opacity}
                    position="absolute"
                    bgColor={'#F8773D'}
                    bRadius='100px'
                    name={reviews[1].name}
                    imageBgColor={'#0092FA'}
                    imageUrl={"N"}
                    userDesc={reviews[1].description}
                    reviewTime={reviews[1].time}
                    reviewStatus={reviews[1].status}
                    opinion={reviews[1].opinion} />
                <SixthSectionCard
                    right="8%"
                    top="70%"
                    x={card3X}
                    y={card3Y}
                    width={360}
                    scale={card3Scale}
                    opacity={card3Opacity}
                    position="absolute"
                    bgColor={'#0092FA'}
                    bRadius='100px'
                    name={reviews[4].name}
                    imageUrl={"L"}
                    imageBgColor={'#F8773D'}
                    userDesc={reviews[4].description}
                    reviewTime={reviews[4].time}
                    reviewStatus={reviews[4].status}
                    opinion={reviews[4].opinion} />
                <SixthSectionCard
                    left="5%"
                    top="60%"
                    x={card2X}
                    y={card2Y}
                    width={360}
                    scale={card2Scale}
                    opacity={card2Opacity}
                    position="absolute"
                    bgColor={'#00E1A6'}
                    bRadius='16px'
                    name={reviews[2].name}
                    imageUrl={"P"}
                    imageBgColor={'#9B3FAA'}
                    userDesc={reviews[2].description}
                    reviewTime={reviews[2].time}
                    reviewStatus={reviews[2].status}
                    opinion={reviews[2].opinion} />
                <SixthSectionCard
                    position="absolute"
                    bgColor={'#FFB9F4'}
                    bRadius='0'
                    right="5%"
                    top="20%"
                    x={card1X}
                    y={card1Y}
                    width={360}
                    scale={card1Scale}
                    opacity={card1Opacity}
                    name={reviews[3].name}
                    imageUrl={"A"}
                    imageBgColor={'#0092FA'}
                    userDesc={reviews[3].description}
                    reviewTime={reviews[3].time}
                    reviewStatus={reviews[3].status}
                    opinion={reviews[3].opinion} />
            </div>
        </section>
            :
            <section ref={ref} id="reviewsCarousel">
                <h2>{t('titleMobile').split('\n')[0]} <br /> {t('titleMobile').split('\n')[1]}</h2>
                <p>{t('subtitle')}</p>
                <div
                    style={{
                        transform:
                            carouselPosition === 1 ? 'translateX(1164px)' :
                                carouselPosition === 2 ? "translateX(776px)" :
                                    carouselPosition === 3 ? "translateX(388px)" :
                                        carouselPosition === 4 ? "translateX(0px)" :
                                            carouselPosition === 5 ? "translateX(-388px)" :
                                                carouselPosition === 6 ? "translateX(-776px)" :
                                                    carouselPosition === 7 ? "translateX(-1164px)" :
                                                        'translateX(0px)'
                    }}

                    id="reviewsCarouselCardsContainer">
                    <SixthSectionCard
                        position="relative"
                        right={0}
                        top={0}
                        x={0}
                        y={0}
                        width={360}
                        height={172}
                        opacity={1}
                        cardOpacity={carouselPosition === 1 ? 1 : 0.5}
                        onClick={() => setCarouselPosition(1)}
                        bgColor={'#C6EF4C'}
                        bRadius='0'
                        name={reviews[0].name}
                        imageUrl={"M"}
                        imageBgColor={'#F8773D'}
                        userDesc={reviews[0].description}
                        reviewTime={reviews[0].time}
                        reviewStatus={reviews[0].status}
                        opinion={reviews[0].opinion} />
                    <SixthSectionCard
                        position="relative"
                        right={0}
                        top={0}
                        x={0}
                        y={0}
                        width={360}
                        height={112}
                        opacity={1}
                        cardOpacity={carouselPosition === 2 ? 1 : 0.5}
                        onClick={() => setCarouselPosition(2)}
                        bgColor={'#F8773D'}
                        bRadius='100px'
                        name={reviews[1].name}
                        imageBgColor={'#0092FA'}
                        imageUrl={"N"}
                        userDesc={reviews[1].description}
                        reviewTime={reviews[1].time}
                        reviewStatus={reviews[1].status}
                        opinion={reviews[1].opinion} />
                    <SixthSectionCard
                        position="relative"
                        right={0}
                        top={0}
                        x={0}
                        y={0}
                        width={360}
                        height={112}
                        opacity={1}
                        cardOpacity={carouselPosition === 3 ? 1 : 0.5}
                        onClick={() => setCarouselPosition(3)}
                        bgColor={'#0092FA'}
                        bRadius='100px'
                        name={reviews[4].name}
                        imageUrl={"L"}
                        imageBgColor={'#F8773D'}
                        userDesc={reviews[4].description}
                        reviewTime={reviews[4].time}
                        reviewStatus={reviews[4].status}
                        opinion={reviews[4].opinion} />

                    <SixthSectionCard
                        position="relative"
                        right={0}
                        top={0}
                        x={0}
                        y={0}
                        width={360}
                        height={167}
                        opacity={1}
                        cardOpacity={carouselPosition === 4 ? 1 : 0.5}
                        onClick={() => setCarouselPosition(4)}
                        bgColor={'#00E1A6'}
                        bRadius='16px'
                        name={reviews[2].name}
                        imageUrl={"P"}
                        imageBgColor={'#9B3FAA'}
                        userDesc={reviews[2].description}
                        reviewTime={reviews[2].time}
                        reviewStatus={reviews[2].status}
                        opinion={reviews[2].opinion} />
                    <SixthSectionCard
                        position="relative"
                        right={0}
                        top={0}
                        x={0}
                        y={0}
                        width={360}
                        height={172}
                        opacity={1}
                        cardOpacity={carouselPosition === 5 ? 1 : 0.5}
                        onClick={() => setCarouselPosition(5)}
                        bgColor={'#FFB9F4'}
                        name={reviews[3].name}
                        imageUrl={"A"}
                        imageBgColor={'#0092FA'}
                        userDesc={reviews[3].description}
                        reviewTime={reviews[3].time}
                        reviewStatus={reviews[3].status}
                        opinion={reviews[3].opinion} />
                    <SixthSectionCard
                        position="relative"
                        bgColor={'#F8773D'} 
                        bRadius='0'
                        right={0}
                        top={0}
                        x={0}
                        y={0}
                        width={360}
                        height={192}
                        opacity={1}
                        cardOpacity={carouselPosition === 6 ? 1 : 0.5}
                        onClick={() => setCarouselPosition(6)}
                        name={reviews[5].name}
                        imageUrl={"V"}
                        imageBgColor={'#0092FA'}
                        userDesc={reviews[5].description}
                        reviewTime={reviews[5].time}
                        reviewStatus={reviews[5].status}
                        opinion={reviews[5].opinion} />

                    <SixthSectionCard
                        position="relative"
                        bgColor={'#0092FA'}
                        bRadius='100px'
                        right={0}
                        top={0}
                        x={0}
                        y={0}
                        width={360}
                        height={117}
                        opacity={1}
                        cardOpacity={carouselPosition === 7 ? 1 : 0.5}
                        onClick={() => setCarouselPosition(7)}
                        name={reviews[6].name}
                        imageUrl={"L"}
                        imageBgColor={'#F8773D'}
                        userDesc={reviews[6].description}
                        reviewTime={reviews[6].time}
                        reviewStatus={reviews[6].status}
                        opinion={reviews[6].opinion} />
                </div>
                <div id="carouselController">
                    <IoIosArrowBack onClick={prevPosition} className="carouselControllerIcon" />
                    {carouselPosition === 1 ? <GoDotFill /> : <GoDot onClick={() => setCarouselPosition(1)} />}
                    {carouselPosition === 2 ? <GoDotFill /> : <GoDot onClick={() => setCarouselPosition(2)} />}
                    {carouselPosition === 3 ? <GoDotFill /> : <GoDot onClick={() => setCarouselPosition(3)} />}
                    {carouselPosition === 4 ? <GoDotFill /> : <GoDot onClick={() => setCarouselPosition(4)} />}
                    {carouselPosition === 5 ? <GoDotFill /> : <GoDot onClick={() => setCarouselPosition(5)} />}
                    {carouselPosition === 6 ? <GoDotFill /> : <GoDot onClick={() => setCarouselPosition(6)} />}
                    {carouselPosition === 7 ? <GoDotFill /> : <GoDot onClick={() => setCarouselPosition(7)} />}
                    <IoIosArrowForward onClick={nextPosition} className="carouselControllerIcon" />
                </div>
            </section>
        }</>
};


