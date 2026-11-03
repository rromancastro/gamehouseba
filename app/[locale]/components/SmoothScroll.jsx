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
        let disposed = false
        let frameId
        let retryId

        // Lenis observes size changes; ScrollTrigger already handles load/resize.
        // Only navigation and fonts need an explicit, coalesced refresh here.
        const refreshScrollBounds = () => {
            cancelAnimationFrame(frameId)
            frameId = requestAnimationFrame(() => {
                frameId = requestAnimationFrame(() => {
                    lenisRef.current?.resize()
                    ScrollTrigger.refresh()
                    scrollToHash()
                })
            })
        }

        const scrollToHash = (hashValue = window.location.hash, attempt = 0) => {
            if (attempt === 0) window.clearTimeout(retryId)
            let hash
            try {
                hash = decodeURIComponent(hashValue.replace("#", ""))
            } catch {
                return false
            }
            if (!hash) return false

            const target = document.getElementById(hash)
            if (!target) {
                if (attempt < 20) {
                    window.clearTimeout(retryId)
                    retryId = window.setTimeout(() => scrollToHash(hashValue, attempt + 1), 50)
                }

                return true
            }

            lenisRef.current?.scrollTo(target, { offset: 0 })

            return true
        }

        const handleAnchorClick = (event) => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            const anchor = event.target.closest?.("a[href*='#']")
            if (!anchor || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return

            const url = new URL(anchor.href, window.location.href)
            const isSamePage = url.origin === window.location.origin && url.pathname === window.location.pathname

            if (!isSamePage || !url.hash) return

            event.preventDefault()

            if (window.location.hash !== url.hash) {
                window.history.pushState(null, "", `${url.pathname}${url.search}${url.hash}`)
            }

            scrollToHash(url.hash)
        }

        const handleHashChange = () => {
            scrollToHash()
        }

        document.addEventListener("click", handleAnchorClick, true)
        window.addEventListener("hashchange", handleHashChange)

        if (!window.location.hash) {
            lenisRef.current?.scrollTo(0, { immediate: true })
            window.scrollTo(0, 0)
        }

        refreshScrollBounds()
        if (document.fonts.status !== "loaded") {
            document.fonts.ready.then(() => {
                if (!disposed) refreshScrollBounds()
            })
        }

        return () => {
            disposed = true
            cancelAnimationFrame(frameId)
            window.clearTimeout(retryId)
            document.removeEventListener("click", handleAnchorClick, true)
            window.removeEventListener("hashchange", handleHashChange)
        }
    }, [pathname])

    return null
}
