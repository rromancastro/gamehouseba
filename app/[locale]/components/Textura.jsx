"use client"

import dynamic from "next/dynamic";
import { useViewportMedia } from "../helpers/useViewportMedia";

const LottieTexture = dynamic(() => import("./LottieTexture"), { ssr: false });

const TEXTURAS = {
    "curvas-verde-aqua": {
        backgroundColor: "#FFB9F4",
    },
    "espiral-naranja-verde": {
        backgroundColor: "#C6EF4C",
    },
    "espiral-rosa-celeste": {
        backgroundColor: "#48AEFD",
    },
    "espiral-rosa-verde": {
        backgroundColor: "#FFB9F4",
    },
    "gotas-rosa-verde": {
        backgroundColor: "#FFB9F4",
    },
    "gotas-rosas-aqua": {
        backgroundColor: "#FFB9F4",
    },
    "ondas-naranja-celeste": {
        backgroundColor: "#48AEFD",
    },
    "ondas-naranja-verde": {
        backgroundColor: "#C6EF4C",
    },
}

const TEXTURA_ALIASES = {
    olas: "curvas-verde-aqua",
    "azul-naranja": "ondas-naranja-celeste",
}

export const Textura = ({ select, speed = 1, autoplay = true, id = '' }) => {
    const { ref, shouldLoad, isVisible } = useViewportMedia();
    const textureKey = TEXTURA_ALIASES[select] ?? select;
    const textura = TEXTURAS[textureKey];

    return (
        <div
        ref={ref}
        id={id}
        className="texturaContainer"
        aria-hidden="true"
            style={{
                backgroundColor: textura?.backgroundColor ?? null,
                width: "100%",
                height: "100%",
                position: "absolute",
                inset: 0,
                zIndex: "-1",
            }}
        >
            {textura && shouldLoad ? <LottieTexture textureKey={textureKey} active={autoplay && isVisible} speed={speed} /> : null}
        </div>
    )
}
