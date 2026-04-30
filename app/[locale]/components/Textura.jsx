"use client"

import { useEffect, useRef } from "react"
import Lottie from "lottie-react"
import curvasVerdeAqua from "../../../public/texturas/curvas-verde-aqua.json"
import espiralNaranjaVerde from "../../../public/texturas/espiral-naranja-verde.json"
import espiralRosaCeleste from "../../../public/texturas/espiral-rosa-celeste.json"
import espiralRosaVerde from "../../../public/texturas/espiral-rosa-verde.json"
import gotasRosaVerde from "../../../public/texturas/gotas-rosa-verde.json"
import gotasRosasAqua from "../../../public/texturas/gotas-rosas-aqua.json"
import ondasNaranjaCeleste from "../../../public/texturas/ondas-naranja-celeste.json"
import ondasNaranjaVerde from "../../../public/texturas/ondas-naranja-verde.json"

const TEXTURAS = {
    "curvas-verde-aqua": {
        animationData: curvasVerdeAqua,
        backgroundColor: "#FFB9F4",
    },
    "espiral-naranja-verde": {
        animationData: espiralNaranjaVerde,
        backgroundColor: "#C6EF4C",
    },
    "espiral-rosa-celeste": {
        animationData: espiralRosaCeleste,
        backgroundColor: "#48AEFD",
    },
    "espiral-rosa-verde": {
        animationData: espiralRosaVerde,
        backgroundColor: "#FFB9F4",
    },
    "gotas-rosa-verde": {
        animationData: gotasRosaVerde,
        backgroundColor: "#FFB9F4",
    },
    "gotas-rosas-aqua": {
        animationData: gotasRosasAqua,
        backgroundColor: "#FFB9F4",
    },
    "ondas-naranja-celeste": {
        animationData: ondasNaranjaCeleste,
        backgroundColor: "#48AEFD",
    },
    "ondas-naranja-verde": {
        animationData: ondasNaranjaVerde,
        backgroundColor: "#C6EF4C",
    },
}

const TEXTURA_ALIASES = {
    olas: "curvas-verde-aqua",
    "azul-naranja": "ondas-naranja-celeste",
}

export const Textura = ({ select, speed = 1, autoplay = true, id = '' }) => {
    const lottieRef = useRef(null)

    const textureKey = TEXTURA_ALIASES[select] ?? select
    const textura = TEXTURAS[textureKey]

    useEffect(() => {
        lottieRef.current?.setSpeed(speed)
    }, [speed, textureKey])

    const lottieProps = {
        loop: true,
        autoplay: autoplay,
        style: {
            width: "100%",
            height: "100%",
        },
        lottieRef,
        rendererSettings: {
            preserveAspectRatio: "xMidYMid slice",
        },
    }

    return (
        <div
        id={id}
        className="texturaContainer"
            style={{
                backgroundColor: textura?.backgroundColor ?? null,
                width: "100%",
                height: "100%",
                position: "absolute",
                inset: 0,
                zIndex: "-1",
            }}
        >
            {textura ? <Lottie animationData={textura.animationData} {...lottieProps} /> : null}
        </div>
    )
}
