"use client"

import { useEffect, useRef } from "react"
import { usePathname } from "next/navigation"
import Lenis from "lenis"
import { gsap } from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"

export default function SmoothScroll() {
    const pathname = usePathname()
    const lenisRef = useRef(null)

    useEffect(() => {
        gsap.registerPlugin(ScrollTrigger)

        const lenis = new Lenis({
            duration: 1.2,
            smoothWheel: true,
            smoothTouch: false,
        })

        lenisRef.current = lenis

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
            lenisRef.current = null
        }
    }, [])

    useEffect(() => {
        if (window.location.hash) return

        lenisRef.current?.scrollTo(0, { immediate: true })
        window.scrollTo(0, 0)
        ScrollTrigger.refresh()
    }, [pathname])

    return null
}
