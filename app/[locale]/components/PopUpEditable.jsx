"use client"
import { useEffect, useRef, useState } from "react";
import PopUpEditableContent from "./PopUpEditableContent";
import { usePathname } from "next/navigation";



const POPUP_SHOWN_KEY = "gamehouse-editable-popup-shown";
const POPUP_STARTED_AT_KEY = "gamehouse-editable-popup-started-at";
const POPUP_DELAY = 1000;

export const PopUpEditable = () => {

    const [config, setConfig] = useState(null);

    const pathname = usePathname();
    const isAdminPage = pathname.split("/").includes("admin");
    const closeTimer = useRef(null);

    const [showPopUp, setShowPopUp] = useState(false);
    const [opacity, setOpacity] = useState(0);

    useEffect(() => {
        if (isAdminPage) return;
        const controller = new AbortController();
        let showTimer;
        async function load() {
            try {
                const response = await fetch("/api/popup", { cache: "no-store", signal: controller.signal });
                if (!response.ok) return;
                const data = await response.json();
                if (controller.signal.aborted || !data.enabled) return;
                setConfig(data);
                let shown = false;
                let startedAt = Date.now();
                try {
                    shown = sessionStorage.getItem(POPUP_SHOWN_KEY) === "true";
                    const stored = Number(sessionStorage.getItem(POPUP_STARTED_AT_KEY));
                    if (Number.isFinite(stored) && stored > 0) startedAt = stored;
                    sessionStorage.setItem(POPUP_STARTED_AT_KEY, String(startedAt));
                } catch { /* The popup also works when browser storage is unavailable. */ }
                if (shown) return;
                showTimer = setTimeout(() => {
                    try { sessionStorage.setItem(POPUP_SHOWN_KEY, "true"); } catch {}
                    setShowPopUp(true);
                }, Math.max(POPUP_DELAY - (Date.now() - startedAt), 0));
            } catch { /* A failed request leaves the popup hidden. */ }
        }
        load();
        return () => { controller.abort(); clearTimeout(showTimer); clearTimeout(closeTimer.current); };
    }, [isAdminPage]);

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
            !isAdminPage && config?.enabled && showPopUp && <article role="dialog" aria-modal="true" aria-labelledby="editablePopupTitle" style={{ opacity: opacity }} id="popUpEditableComponent">
                <PopUpEditableContent config={config} onClose={handleCerrarPopUp} />
            </article>
        }
    </>
};
