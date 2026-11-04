"use client";

import { useEffect } from "react";
import { useViewportMedia } from "../helpers/useViewportMedia";

const OPTIMIZED_VIDEOS = {
    "/home/heroVideo.mp4": { src: "/home/hero-desktop.mp4", mobileSrc: "/home/hero-mobile.mp4", poster: "/home/header.avif" },
    "/newyork/newyork.mp4": { src: "/newyork/newyork-optimized.mp4", poster: "/newyork/newyork-poster.webp" },
};

export const Video = ({ src, eager = false, className, style, poster }) => {
    const { ref, shouldLoad, isVisible } = useViewportMedia();
    const media = OPTIMIZED_VIDEOS[src] ?? { src };
    const load = eager || shouldLoad;

    useEffect(() => {
        if (load) ref.current.load();
    }, [load, src, ref]);

    useEffect(() => {
        const video = ref.current;
        const syncPlayback = () => {
            if (load && isVisible && !document.hidden) {
                video.play().catch(() => { /* The poster remains if autoplay is blocked. */ });
            } else video.pause();
        };
        syncPlayback();
        document.addEventListener("visibilitychange", syncPlayback);
        video.addEventListener("loadeddata", syncPlayback);
        video.addEventListener("touchstart", syncPlayback, { passive: true });
        return () => {
            document.removeEventListener("visibilitychange", syncPlayback);
            video.removeEventListener("loadeddata", syncPlayback);
            video.removeEventListener("touchstart", syncPlayback);
        };
    }, [load, isVisible, src, ref]);

    return <video ref={ref} className={className} muted loop playsInline preload={load ? "metadata" : "none"}
        poster={poster ?? media.poster} aria-hidden="true"
        style={{ height: "100%", width: "100%", objectFit: "cover", ...style }}>
        {load && media.mobileSrc && <source src={media.mobileSrc} media="(max-width: 767px)" type="video/mp4" />}
        {load && <source src={media.src} type="video/mp4" />}
    </video>;
};
