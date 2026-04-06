"use client"

import { useEffect, useRef } from "react"
import Image from "next/image"
import Link from "next/link"
import { gsap } from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"

export const HomeHeader = () => {
    const sectionRef = useRef(null)
    const windowRef = useRef(null)
    const contentRef = useRef(null)

    useEffect(() => {
        gsap.registerPlugin(ScrollTrigger)

        const section = sectionRef.current
        const windowElement = windowRef.current
        const contentElement = contentRef.current

        if (!section || !windowElement || !contentElement) {
            return
        }

        const mm = gsap.matchMedia()

        mm.add(
            {
                desktop: "(min-width: 768px)",
                mobile: "(max-width: 767px)",
            },
            (context) => {
                const { desktop } = context.conditions
                const steps = desktop
                    ? [
                        { width: "155vmax", height: "145vmax" },
                        { width: "82vmin", height: "82vmin" },
                        { width: "74vmin", height: "74vmin" },
                        { width: "68vmin", height: "68vmin" },
                    ]
                    : [
                        { width: "172vmax", height: "160vmax" },
                        { width: "72vmin", height: "72vmin" },
                        { width: "54vmin", height: "54vmin" },
                        { width: "38vmin", height: "38vmin" },
                    ]

                gsap.set(windowElement, {
                    "--octagon-width": steps[0].width,
                    "--octagon-height": steps[0].height,
                })

                gsap.set(contentElement, {
                    opacity: 1,
                    y: 0,
                })

                gsap.timeline({
                    scrollTrigger: {
                        trigger: section,
                        start: "top top",
                        end: "bottom bottom",
                        scrub: 1,
                    },
                })
                    .to(contentElement, {
                        opacity: 0,
                        y: desktop ? 96 : 64,
                        duration: 1.15,
                        ease: "none",
                    })
                    .to(windowElement, {
                        "--octagon-width": steps[1].width,
                        "--octagon-height": steps[1].height,
                        duration: 1,
                        ease: "none",
                    }, 0.35)
                    .to(windowElement, {
                        "--octagon-width": steps[2].width,
                        "--octagon-height": steps[2].height,
                        duration: 1,
                        ease: "none",
                    })
                    .to(windowElement, {
                        "--octagon-width": steps[3].width,
                        "--octagon-height": steps[3].height,
                        duration: 1,
                        ease: "none",
                    })
            }
        )

        return () => {
            mm.revert()
        }
    }, [])

    return <section id="homeHeader" ref={sectionRef}>
        <div className="homeHeader__sticky">
            <div className="homeHeader__backdrop" />

            <div className="homeHeader__window" ref={windowRef}>
                <div className="homeHeader__scene">
                    <h1>
                        ESCAPÁ DE<br />
                        LA RUTINA
                    </h1>

                    <div className="homeHeader__content" ref={contentRef}>
                        <Image id="homeHeaderImg" src="/home/headerText.png" alt="header" width={2000} height={2000} priority />

                        <div className="homeHeader__copy">
                            <p>Viví los 60 minutos <br /> más intensos de <br /> Buenos Aires.</p>
                            <Link className="button-g" href={"/"}>Ver turnos disponibles</Link>
                            <p>*Cupos limitados, reserva con tiempo.</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </section>
}
