"use client"

import { useEffect } from "react"
import Lenis from "lenis"
import { gsap } from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"

export default function SmoothScroll() {
    useEffect(() => {
        gsap.registerPlugin(ScrollTrigger)

        const lenis = new Lenis({
            duration: 1.2,
            smoothWheel: true,
            smoothTouch: false,
        })

        const updateScroll = () => {
            ScrollTrigger.update()
        }

        const onTick = (time) => {
            lenis.raf(time * 1000)
        }

        lenis.on("scroll", updateScroll)
        gsap.ticker.add(onTick)
        gsap.ticker.lagSmoothing(0)

        return () => {
            lenis.off("scroll", updateScroll)
            gsap.ticker.remove(onTick)
            lenis.destroy()
        }
    }, [])

    return null
}
