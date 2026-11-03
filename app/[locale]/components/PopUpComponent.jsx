"use client"
import { useEffect, useState } from "react";
import { LinkComponent } from "./LinkComponent";
import { useTranslations } from "next-intl";

const POPUP_SHOWN_KEY = "gamehouse-popup-shown";
const POPUP_STARTED_AT_KEY = "gamehouse-popup-started-at";
const POPUP_DELAY = 40000;

export const PopUpComponent = () => {

    const t = useTranslations('popup');
    const theBarberShop = useTranslations('rooms.theBarberShop');
    const buttons = useTranslations('common.buttons');
    const [showPopUp, setShowPopUp] = useState(false);
    const [opacity, setOpacity] = useState(0);

    useEffect(() => {
        if (sessionStorage.getItem(POPUP_SHOWN_KEY) === "true") return;

        const storedStartedAt = Number(sessionStorage.getItem(POPUP_STARTED_AT_KEY));
        const startedAt = Number.isFinite(storedStartedAt) && storedStartedAt > 0 ? storedStartedAt : Date.now();
        sessionStorage.setItem(POPUP_STARTED_AT_KEY, String(startedAt));

        const elapsed = Date.now() - startedAt;
        const remainingDelay = Math.max(POPUP_DELAY - elapsed, 0);

        const showTimer = setTimeout(() => {
            sessionStorage.setItem(POPUP_SHOWN_KEY, "true");
            setShowPopUp(true);
        }, remainingDelay);

        return () => clearTimeout(showTimer);
    }, [])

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
        setTimeout(() => {
            setShowPopUp(false);
        }, [1000])
    }

    return <>
        {
            showPopUp && <article style={{ opacity: opacity }} id="popUpComponent">
                <div id="popUpContent">
                    <div>
                        <h2>{t('title')}</h2>
                        <p>{t('description')}</p>
                    </div>

                    <div>
                        <h3>
                            the <br />
                            barber shop
                        </h3>
                        <p>{theBarberShop('headerSubtitle')}</p>
                        <LinkComponent href={'/reservar?sala=theBarberShop'} className='button-g'>{buttons('availableSlots')}</LinkComponent>
                        <svg onClick={handleCerrarPopUp} width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M0.883789 0.884766L12.8838 12.8848" stroke="#0A001A" strokeWidth="2.5" />
                            <path d="M12.8838 0.884766L0.883789 12.8848" stroke="#0A001A" strokeWidth="2.5" />
                        </svg>
                    </div>

                </div>
            </article>
        }
    </>
};
