"use client"

import { useEffect, useRef, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { gsap } from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { LinkComponent } from "../../components/LinkComponent"
import { useTranslations } from "next-intl"
import { usePathname } from "next/navigation"

export const HomeHeader = () => {
    const t = useTranslations('home.header')
    const sectionRef = useRef(null)
    const videoRef = useRef(null)
    const windowRef = useRef(null)
    const contentRef = useRef(null)
    const [isVideoBlocked, setIsVideoBlocked] = useState(false)

    const pathname = usePathname();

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
                        { scaleX: 2.35, scaleY: 2.2 },
                        { scaleX: 1.2, scaleY: 1.2 },
                        { scaleX: 0.96, scaleY: 0.96 },
                        { scaleX: 0.33, scaleY: 0.33 },
                    ]
                    : [
                        { scaleX: 2.7, scaleY: 2.5 },
                        { scaleX: 0.72, scaleY: 0.72 },
                        { scaleX: 0.52, scaleY: 0.52 },
                        { scaleX: 0.32, scaleY: 0.32 },
                    ]

                gsap.set(windowElement, {
                    scaleX: steps[0].scaleX,
                    scaleY: steps[0].scaleY,
                    rotation: 22,
                    svgOrigin: "50 50",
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
                        y: desktop ? -96 : -64,
                        duration: 1.15,
                        ease: "none",
                    })
                    .to(windowElement, {
                        scaleX: steps[1].scaleX,
                        scaleY: steps[1].scaleY,
                        duration: 1,
                        ease: "none",
                    }, 0.35)
                    .to(windowElement, {
                        scaleX: steps[2].scaleX,
                        scaleY: steps[2].scaleY,
                        duration: 1,
                        ease: "none",
                    })
                    .to(windowElement, {
                        scaleX: steps[3].scaleX,
                        scaleY: steps[3].scaleY,
                        duration: 1,
                        ease: "none",
                    })
            }
        )

        return () => {
            mm.revert()
        }
    }, [])

    useEffect(() => {
        const video = videoRef.current
        if (!video) return

        video.muted = true
        video.defaultMuted = true
        video.playsInline = true
        video.setAttribute("muted", "")
        video.setAttribute("playsinline", "")
        video.setAttribute("webkit-playsinline", "")
        video.removeAttribute("controls")

        const playVideo = async () => {
            try {
                await video.play()
                setIsVideoBlocked(false)
            } catch {
                setIsVideoBlocked(true)
            }
        }

        playVideo()

        document.addEventListener("visibilitychange", playVideo)
        window.addEventListener("touchstart", playVideo, { once: true })

        return () => {
            document.removeEventListener("visibilitychange", playVideo)
            window.removeEventListener("touchstart", playVideo)
        }
    }, [])

    return <section id="homeHeader" ref={sectionRef}>
        <div className="homeHeader__sticky">
            <div className="homeHeader__scene">
                <Image
                    className="homeHeader__videoFallback"
                    src="/home/header.avif"
                    alt=""
                    fill
                    priority
                    aria-hidden="true"
                />
                <video
                    ref={videoRef}
                    className={`homeHeader__video${isVideoBlocked ? " homeHeader__video--hidden" : ""}`}
                    autoPlay
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    aria-hidden="true"
                >
                    <source src="/home/heroVideo.mp4" type="video/mp4" />
                </video>

                <div className="homeHeader__content" ref={contentRef}>
                    
                    <div className="homeHeaderImageContainer">
                        <p>Salas de Escape</p>
                        {
                            pathname === "/en" ?
                            <Image id="homeHeaderImg" src="/home/headerTextEn.png" alt={t('imageAlt')} width={2000} height={2000} quality={100} priority />
                            :
                            <Image id="homeHeaderImg" src="/home/headerText.png" alt={t('imageAlt')} width={2000} height={2000} quality={100} priority />
                        }
                    </div>
                <h1>
                    {t('title').split('\n')[0]}
                    <br /> 
                    {t('title').split('\n')[1]} 
                    <br />
                    {t('title').split('\n')[2]}
                </h1>
                    <div className="homeHeader__copy">
                        <p>{t('subtitle')}</p>
                        <LinkComponent className="button-g" href={"/reservar"}>{t('button')}</LinkComponent>
                        <p>{t('p')}</p>
                    </div>
                </div>
            </div>

            <svg className="homeHeader__mask" aria-hidden="true" preserveAspectRatio="xMidYMid slice" viewBox="0 0 100 100">
                <defs>
                    <mask id="homeHeaderMask" maskUnits="userSpaceOnUse">
                        <rect x="-120" y="-120" width="340" height="340" fill="white" />
                        <g ref={windowRef}>
                            <polygon
                                className="homeHeader__windowShape"
                                points="29,0 71,0 100,29 100,71 71,100 29,100 0,71 0,29"
                                fill="black"
                            />
                        </g>
                    </mask>
                </defs>

                <rect x="-120" y="-120" width="340" height="340" fill="#0A001A" mask="url(#homeHeaderMask)" />
            </svg>
        </div>
    </section>
}
