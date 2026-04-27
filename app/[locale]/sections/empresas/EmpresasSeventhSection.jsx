"use client"
import { useState } from "react";
import { SixthSectionCard } from "../../components";
import { GoDot, GoDotFill } from "react-icons/go";
import { IoIosArrowBack, IoIosArrowForward } from "react-icons/io";

export const EmpresasSeventhSection = () => {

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
        <h2>algunos <br /> comentarios</h2>
        <p>Miles de equipos ya lo jugaron y esta es su opinión.</p>
        <div
            style={{
                transform:
                    carouselPosition === 1 ? 'translateX(564px)' :
                        carouselPosition === 2 ? "translateX(376px)" :
                            carouselPosition === 3 ? "translateX(188px)" :
                                carouselPosition === 4 ? "translateX(0px)" :
                                    carouselPosition === 5 ? "translateX(-188px)" :
                                        carouselPosition === 6 ? "translateX(-376px)" :
                                            carouselPosition === 7 ? "translateX(-564px)" :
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
                width={carouselPosition === 1 ? 360 : 160}
                height={carouselPosition === 1 ? 182 : 160}
                opacity={carouselPosition === 1 ? 1 : 0}
                name={"Andrea Utard"}
                imageUrl={"/home/sixthSection/card1.png"}
                userDesc={"Local Guide - 37 opiniones - 57 fotos"}
                opinion={'Festejamos el cumple de nuestra hija (11 años) y todos la pasaron súper bien! Optamos por la versión Smart (nosotros llevamos la comida fría y bebida) y tanto la coordinación previa con Vicky como el durante, impecable!'} />
            <SixthSectionCard
                position="relative"
                bgColor={'#9B3FAA'}
                bRadius='8px'
                right={0}
                top={0}
                x={0}
                y={0}
                width={carouselPosition === 2 ? 360 : 160}
                height={carouselPosition === 2 ? 182 : 160}
                opacity={carouselPosition === 2 ? 1 : 0}
                name={"Andrea Utard"}
                imageUrl={"/home/sixthSection/card1.png"}
                userDesc={"Local Guide - 37 opiniones - 57 fotos"}
                opinion={'Festejamos el cumple de nuestra hija (11 años) y todos la pasaron súper bien! Optamos por la versión Smart (nosotros llevamos la comida fría y bebida) y tanto la coordinación previa con Vicky como el durante, impecable!'} />
            <SixthSectionCard
                position="relative"
                bgColor={'#C6EF4C'}
                bRadius='48px'
                right={0}
                top={0}
                x={0}
                y={0}
                width={carouselPosition === 3 ? 360 : 160}
                height={carouselPosition === 3 ? 182 : 160}
                opacity={carouselPosition === 3 ? 1 : 0}
                name={"Andrea Utard"}
                imageUrl={"/home/sixthSection/card1.png"}
                userDesc={"Local Guide - 37 opiniones - 57 fotos"}
                opinion={'Festejamos el cumple de nuestra hija (11 años) y todos la pasaron súper bien! Optamos por la versión Smart (nosotros llevamos la comida fría y bebida) y tanto la coordinación previa con Vicky como el durante, impecable!'} />
            <SixthSectionCard
                position="relative"
                bgColor={'#FFB9F4'}
                bRadius='0'
                right={0}
                top={0}
                x={0}
                y={0}
                width={carouselPosition === 4 ? 360 : 160}
                height={carouselPosition === 4 ? 182 : 160}
                opacity={carouselPosition === 4 ? 1 : 0}
                name={"Andrea Utard"}
                imageUrl={"/home/sixthSection/card1.png"}
                userDesc={"Local Guide - 37 opiniones - 57 fotos"}
                opinion={'Festejamos el cumple de nuestra hija (11 años) y todos la pasaron súper bien! Optamos por la versión Smart (nosotros llevamos la comida fría y bebida) y tanto la coordinación previa con Vicky como el durante, impecable!'} />
            <SixthSectionCard
                position="relative"
                bgColor={'#F8773D'}
                bRadius='100px'
                right={0}
                top={0}
                x={0}
                y={0}
                width={carouselPosition === 5 ? 360 : 160}
                height={carouselPosition === 5 ? 182 : 160}
                opacity={carouselPosition === 5 ? 1 : 0}
                name={"Andrea Utard"}
                imageUrl={"/home/sixthSection/card1.png"}
                userDesc={"Local Guide - 37 opiniones - 57 fotos"}
                opinion={'Festejamos el cumple de nuestra hija (11 años) y todos la pasaron súper bien! Optamos por la versión Smart (nosotros llevamos la comida fría y bebida) y tanto la coordinación previa con Vicky como el durante, impecable!'} />
            <SixthSectionCard
                position="relative"
                bgColor={'#00E1A6'}
                bRadius='0'
                right={0}
                top={0}
                x={0}
                y={0}
                width={carouselPosition === 6 ? 360 : 160}
                height={carouselPosition === 6 ? 182 : 160}
                opacity={carouselPosition === 6 ? 1 : 0}
                name={"Andrea Utard"}
                imageUrl={"/home/sixthSection/card1.png"}
                userDesc={"Local Guide - 37 opiniones - 57 fotos"}
                opinion={'Festejamos el cumple de nuestra hija (11 años) y todos la pasaron súper bien! Optamos por la versión Smart (nosotros llevamos la comida fría y bebida) y tanto la coordinación previa con Vicky como el durante, impecable!'} />
            <SixthSectionCard
                position="relative"
                bgColor={'#0092FA'}
                bRadius='100px'
                right={0}
                top={0}
                x={0}
                y={0}
                width={carouselPosition === 7 ? 360 : 160}
                height={carouselPosition === 7 ? 182 : 160}
                opacity={carouselPosition === 7 ? 1 : 0}
                name={"Andrea Utard"}
                imageUrl={"/home/sixthSection/card1.png"}
                userDesc={"Local Guide - 37 opiniones - 57 fotos"}
                opinion={'Festejamos el cumple de nuestra hija (11 años) y todos la pasaron súper bien! Optamos por la versión Smart (nosotros llevamos la comida fría y bebida) y tanto la coordinación previa con Vicky como el durante, impecable!'} />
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
