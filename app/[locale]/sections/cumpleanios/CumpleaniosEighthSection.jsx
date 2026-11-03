"use client"
import { useState } from "react";
import { SixthSectionCard } from "../../components/SixthSectionCard";
import { GoDot, GoDotFill } from "react-icons/go";
import { IoIosArrowBack, IoIosArrowForward } from "react-icons/io";
import { useTranslations } from "next-intl";

export const CumpleaniosEighthSection = () => {
    const t = useTranslations('common.reviews');
    const reviews = t.raw('birthdayItems');

    const [carouselPosition, setCarouselPosition] = useState(4);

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
    return <section id="reviewsCarousel">
        <h2>{t('someCommentsTitle').split('\n')[0]} <br /> {t('someCommentsTitle').split('\n')[1]}</h2>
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
                bgColor={'#FFB9F4'}
                bRadius='100px'
                right={0}
                top={0}
                x={0}
                y={0}
                width={360}
                height={182}
                opacity={1}
                cardOpacity={carouselPosition === 1 ? 1 : 0.5}
                onClick={() => setCarouselPosition(1)}
                name={reviews[0].name}
                imageUrl={"M"}
                imageBgColor={'#9B3FAA'}
                userDesc={reviews[0].description}
                reviewTime={reviews[0].time}
                reviewStatus={reviews[0].status}
                opinion={reviews[0].opinion} />
            <SixthSectionCard
                position="relative"
                bgColor={'#0092FA'}
                bRadius='8px'
                right={0}
                top={0}
                x={0}
                y={0}
                width={360}
                height={182}
                opacity={1}
                cardOpacity={carouselPosition === 2 ? 1 : 0.5}
                onClick={() => setCarouselPosition(2)}
                name={reviews[1].name}
                imageUrl={"M"}
                imageBgColor={'#C6EF4C'}
                userDesc={reviews[1].description}
                reviewTime={reviews[1].time}
                reviewStatus={reviews[1].status}
                opinion={reviews[1].opinion} />
            <SixthSectionCard
                position="relative"
                bgColor={'#C6EF4C'}
                bRadius='48px'
                right={0}
                top={0}
                x={0}
                y={0}
                width={360}
                height={182}
                opacity={1}
                cardOpacity={carouselPosition === 3 ? 1 : 0.5}
                onClick={() => setCarouselPosition(3)}
                name={reviews[2].name}
                imageUrl={"S"}
                imageBgColor={'#00E1A6'}
                userDesc={reviews[2].description}
                reviewTime={reviews[2].time}
                reviewStatus={reviews[2].status}
                opinion={reviews[2].opinion} />
            <SixthSectionCard
                position="relative"
                bgColor={'#FFB9F4'}
                bRadius='0'
                right={0}
                top={0}
                x={0}
                y={0}
                width={360}
                height={182}
                opacity={1}
                cardOpacity={carouselPosition === 4 ? 1 : 0.5}
                onClick={() => setCarouselPosition(4)}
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
                bRadius='100px'
                right={0}
                top={0}
                x={0}
                y={0}
                width={360}
                height={162}
                opacity={1}
                cardOpacity={carouselPosition === 5 ? 1 : 0.5}
                onClick={() => setCarouselPosition(5)}
                name={reviews[4].name}
                imageUrl={"S"}
                imageBgColor={'#0092FA'}
                userDesc={reviews[4].description}
                reviewTime={reviews[4].time}
                reviewStatus={reviews[4].status}
                opinion={reviews[4].opinion} />
            <SixthSectionCard
                position="relative"
                bgColor={'#00E1A6'}
                bRadius='0'
                right={0}
                top={0}
                x={0}
                y={0}
                width={360}
                height={142}
                opacity={1}
                cardOpacity={carouselPosition === 6 ? 1 : 0.5}
                onClick={() => setCarouselPosition(6)}
                name={reviews[5].name}
                imageUrl={"M"}
                imageBgColor={'#9B3FAA'}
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
                height={162}
                opacity={1}
                cardOpacity={carouselPosition === 7 ? 1 : 0.5}
                onClick={() => setCarouselPosition(7)}
                name={reviews[6].name}
                imageUrl={"M"}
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
}
