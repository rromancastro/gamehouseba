"use client";

import { useEffect, useEffectEvent } from "react";

// Decorative animations should do no work offscreen, in a background tab,
// or when the visitor requests reduced motion.
export function useVisibleInterval(ref, callback, delay) {
    const onTick = useEffectEvent(callback);

    useEffect(() => {
        const element = ref.current;
        if (!element) return;
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
        let visible = false;
        let interval;
        const stop = () => {
            window.clearInterval(interval);
            interval = undefined;
        };
        const sync = () => {
            if (!visible || document.hidden || reducedMotion.matches) {
                stop();
            } else if (interval === undefined) {
                interval = window.setInterval(() => onTick(), delay);
            }
        };
        const observer = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            sync();
        });
        observer.observe(element);
        document.addEventListener("visibilitychange", sync);
        reducedMotion.addEventListener("change", sync);
        return () => {
            stop();
            observer.disconnect();
            document.removeEventListener("visibilitychange", sync);
            reducedMotion.removeEventListener("change", sync);
        };
    }, [ref, delay]);
}
