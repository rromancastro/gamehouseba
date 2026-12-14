"use client"
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useLocale } from "next-intl";
import { getInternalPathname } from "@/app/lib/routes";
import { isPopupActive } from "@/app/lib/popupConfig";
const PopUpEditableContent = dynamic(() => import("./PopUpEditableContent"));
const mobileHomeQuery = "(max-width: 760px)";
const isMobileHomeWidth = () => window.matchMedia(mobileHomeQuery).matches;
const assumeMobileUntilHydration = () => true;
const subscribeToMobileWidth = (callback) => {
    const media = window.matchMedia(mobileHomeQuery);
    media.addEventListener("change", callback);
    return () => media.removeEventListener("change", callback);
};

export const PopUpEditable = () => {

    const [config, setConfig] = useState(null);

    const pathname = usePathname();
    const locale = useLocale();
    const isAdminPage = pathname.split("/").includes("admin");
    const basePath = pathname.replace(/^\/(es|en)(?=\/|$)/, "") || "/";
    const internalPath = getInternalPathname(basePath, locale);
    const mobile = useSyncExternalStore(subscribeToMobileWidth, isMobileHomeWidth, assumeMobileUntilHydration);
    const isHome = internalPath === "/" || internalPath === "/home-nuevo";
    const isPopupExcluded = isAdminPage || internalPath === "/cumpleanios" || internalPath === "/reservar" || internalPath === "/reservar/datos" || (mobile && isHome);
    const closeTimer = useRef(null);

    const [showPopUp, setShowPopUp] = useState(false);
    const [opacity, setOpacity] = useState(0);

    useEffect(() => {
        if (isPopupExcluded) return;
        const controller = new AbortController();
        let showTimer;
        let expiryTimer;
        // Long schedules must not overflow the browser's 32-bit timeout limit.
        function expireAt(endsAt) {
            const remaining = Date.parse(endsAt) - Date.now();
            if (remaining <= 0) { setShowPopUp(false); return; }
            expiryTimer = setTimeout(() => expireAt(endsAt), Math.min(remaining, 2147483647));
        }
        async function load() {
            try {
                const response = await fetch("/api/popup", { cache: "no-store", signal: controller.signal });
                if (!response.ok) return;
                const data = await response.json();
                if (controller.signal.aborted || !data.enabled) return;
                setConfig(data);
                showTimer = setTimeout(() => {
                    if (!controller.signal.aborted && isPopupActive(data)) setShowPopUp(true);
                }, data.delaySeconds * 1000);
                if (data.endsAt) expireAt(data.endsAt);
            } catch { /* A failed request leaves the popup hidden. */ }
        }
        load();
        return () => { controller.abort(); clearTimeout(showTimer); clearTimeout(expiryTimer); clearTimeout(closeTimer.current); };
    }, [isPopupExcluded]);

    useEffect(() => {
        let opacityTimer;

        if (showPopUp) {
            opacityTimer = setTimeout(() => {
                setOpacity(1);
            }, 100);
        }

        return () => clearTimeout(opacityTimer);
    }, [showPopUp])

    const handleCerrarPopUp = () => {
        setOpacity(0);
        clearTimeout(closeTimer.current);
        closeTimer.current = setTimeout(() => { setShowPopUp(false); }, 1000);
    }

    return <>
        {
            !isPopupExcluded && config?.enabled && showPopUp && <article role="dialog" aria-modal="true" aria-labelledby="editablePopupTitle" style={{ opacity: opacity }} id="popUpEditableComponent">
                <PopUpEditableContent config={config} onClose={handleCerrarPopUp} />
            </article>
        }
    </>
};
