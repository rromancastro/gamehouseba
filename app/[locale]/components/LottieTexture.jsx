"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Lottie from "lottie-react";

export default function LottieTexture({ textureKey, active, speed }) {
    const lottieRef = useRef(null);
    const [animation, setAnimation] = useState(null);

    useEffect(() => {
        const controller = new AbortController();
        fetch(`/texturas/${textureKey}.json`, { signal: controller.signal, cache: "force-cache" })
            .then(response => {
                if (!response.ok) throw new Error("Texture unavailable");
                return response.json();
            })
            .then(data => {
                if (!controller.signal.aborted) setAnimation({ key: textureKey, data });
            })
            .catch(() => { /* Keep the background when the texture cannot load. */ });
        return () => controller.abort();
    }, [textureKey]);

    const syncPlayback = useCallback(() => {
        lottieRef.current?.setSpeed(speed);
        if (active && !document.hidden && speed > 0) lottieRef.current?.play();
        else lottieRef.current?.pause();
    }, [active, speed]);

    useEffect(() => {
        syncPlayback();
        document.addEventListener("visibilitychange", syncPlayback);
        return () => document.removeEventListener("visibilitychange", syncPlayback);
    }, [syncPlayback]);

    if (animation?.key !== textureKey) return null;

    return <Lottie animationData={animation.data} loop autoplay={false}
        lottieRef={lottieRef} onDOMLoaded={syncPlayback}
        style={{ width: "100%", height: "100%" }}
        rendererSettings={{ preserveAspectRatio: "xMidYMid slice" }} />;
}
