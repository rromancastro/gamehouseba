"use client"
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
const POPUP_DELAY = 12000;
const PopUpEditableContent = dynamic(() => import("./PopUpEditableContent"));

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
                showTimer = setTimeout(() => {
                    setShowPopUp(true);
                }, POPUP_DELAY);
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
