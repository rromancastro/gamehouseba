"use client";

import { useEffect, useRef, useState } from "react";

// Fetch nearby media once, but only animate it while it is on screen.
export function useViewportMedia() {
    const ref = useRef(null);
    const [shouldLoad, setShouldLoad] = useState(false);
    const [isVisible, setIsVisible] = useState(false);

    useEffect(() => {
        const element = ref.current;
        if (!element) return;
        const preload = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) {
                setShouldLoad(true);
                preload.disconnect();
            }
        }, { rootMargin: "300px" });
        const visibility = new IntersectionObserver(([entry]) => {
            setIsVisible(entry.isIntersecting);
        });
        preload.observe(element);
        visibility.observe(element);
        return () => {
            preload.disconnect();
            visibility.disconnect();
        };
    }, []);

    return { ref, shouldLoad, isVisible };
}
