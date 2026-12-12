"use client";

import { useEffect } from "react";
import { useViewportMedia } from "../helpers/useViewportMedia";

const OPTIMIZED_VIDEOS = {
    "/home/heroVideo.mp4": { src: "/home/hero-desktop.mp4", mobileSrc: "/home/hero-mobile.mp4", poster: "/home/header.avif" },
    "/newyork/newyork.mp4": { src: "/newyork/newyork-optimized.mp4", poster: "/newyork/newyork-poster.webp" },
};

export const Video = ({ src, eager = false, className, style, poster, description }) => {
    const { ref, shouldLoad, isVisible } = useViewportMedia();
    const media = OPTIMIZED_VIDEOS[src] ?? { src };
    const load = eager || shouldLoad;

    useEffect(() => {
        if (!load) return;
        const video = ref.current;
        let idleId;
        let timerId;
        const startLoading = () => {
            // Select once, before assigning src. Never expose both variants to
            // the HTML preload scanner or restart a video on viewport resize.
            video.preload = "metadata";
            video.src = media.mobileSrc && window.matchMedia("(max-width: 767px)").matches
                ? media.mobileSrc : media.src;
            video.load();
        };
        const scheduleLoading = () => {
            if (window.requestIdleCallback) {
                idleId = window.requestIdleCallback(startLoading, { timeout: 1500 });
            } else {
                timerId = window.setTimeout(startLoading, 200);
            }
        };
        // Keep the lightweight poster visible while critical assets load.
        if (eager && document.readyState !== "complete") {
            window.addEventListener("load", scheduleLoading, { once: true });
        } else if (eager) {
            scheduleLoading();
        } else {
            startLoading();
        }
        return () => {
            window.removeEventListener("load", scheduleLoading);
            if (idleId !== undefined) window.cancelIdleCallback(idleId);
            window.clearTimeout(timerId);
        };
    }, [load, media.src, media.mobileSrc, eager, ref]);

    useEffect(() => {
        const video = ref.current;
        const syncPlayback = () => {
            if (load && video.getAttribute("src") && isVisible && !document.hidden) {
                video.play().catch(() => { /* The poster remains if autoplay is blocked. */ });
            } else video.pause();
        };
        syncPlayback();
        document.addEventListener("visibilitychange", syncPlayback);
        video.addEventListener("loadeddata", syncPlayback);
        video.addEventListener("loadedmetadata", syncPlayback);
        video.addEventListener("touchstart", syncPlayback, { passive: true });
        return () => {
            document.removeEventListener("visibilitychange", syncPlayback);
            video.removeEventListener("loadeddata", syncPlayback);
            video.removeEventListener("loadedmetadata", syncPlayback);
            video.removeEventListener("touchstart", syncPlayback);
        };
    }, [load, isVisible, src, ref]);

    return <video ref={ref} className={className} muted loop playsInline preload="none"
        poster={poster ?? media.poster} role={description ? "img" : undefined}
        aria-label={description} aria-hidden={description ? undefined : true}
        style={{ height: "100%", width: "100%", objectFit: "cover", ...style }}>
    </video>;
};
