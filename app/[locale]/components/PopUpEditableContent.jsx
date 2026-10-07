"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { LinkComponent } from "./LinkComponent";
import { POPUP_COLORS } from "@/app/lib/popupConfig";

export default function PopUpEditableContent({ config, onClose }) {
    const [copied, setCopied] = useState(false);
    const buttons = useTranslations("common.buttons");
    async function copyCode() {
        try { await navigator.clipboard.writeText(config.code); setCopied(true); } catch { setCopied(false); }
    }
    return (
        <div id="popUpEditableContent" className={POPUP_COLORS[config.color]}>
                    <svg role="button" tabIndex={0} aria-label="Cerrar popup" onKeyDown={event => { if (event.key === "Enter" || event.key === " " || event.key === "Escape") { event.preventDefault(); onClose(); } }} onClick={onClose} width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M0.883789 0.884766L12.8838 12.8848" stroke="#fff" strokeWidth="2.5" />
                        <path d="M12.8838 0.884766L0.883789 12.8848" stroke="#fff" strokeWidth="2.5" />
                    </svg>
                    <div id="popUpEditableContentContainer">
                        <h2 id="editablePopupTitle">{config.title}</h2>
                        <p>{config.subtitle}</p>
                        <div>
                            <p>TU CÓDIGO DE DESCUENTO
                                <span>{config.code}</span>
                            </p>
                            <svg role="button" tabIndex={0} aria-label={copied ? "Código copiado" : "Copiar código"} onClick={copyCode} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); copyCode(); } }} width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M3.99918 16.0001C2.8991 16.0001 1.99902 15.1001 1.99902 14V3.99918C1.99902 2.8991 2.8991 1.99902 3.99918 1.99902H14C15.1001 1.99902 16.0001 2.8991 16.0001 3.99918M9.99966 7.9995H20.0005C21.1051 7.9995 22.0006 8.89501 22.0006 9.99966V20.0005C22.0006 21.1051 21.1051 22.0006 20.0005 22.0006H9.99966C8.89501 22.0006 7.9995 21.1051 7.9995 20.0005V9.99966C7.9995 8.89501 8.89501 7.9995 9.99966 7.9995Z" stroke="white" strokeWidth="2" strokeLinecap="round" />
                            </svg>
                        </div>
                        <LinkComponent href={'/reservar'} className='button-g' onClick={onClose}>{buttons('availableSlots')}</LinkComponent>
                    </div>

                    <svg width="219" height="225" viewBox="0 0 219 225" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M87.2324 61.4038L116.367 87.0736C138.011 59.5116 136.293 33.3176 119.298 13.8031C105.098 -2.49697 64.9925 -9.79211 28.7353 23.1272C-7.40748 55.9325 -4.77351 97.0588 11.122 112.037C25.5287 125.601 59.2436 135.176 91.4239 111.193L125.689 150.564C115.817 159.364 106.334 167.594 100.127 172.586L119.71 193.97C125.116 188.43 133.911 180.041 143.554 171.104L152.921 181.865C143.348 190.391 134.186 198.324 128.139 203.157L147.722 224.541C152.967 219.184 161.465 211.091 170.81 202.428L182.033 215.331L205.28 193.537L193.737 181.591C203.54 172.86 212.907 164.721 219 159.82L199.417 138.436C193.943 144.044 184.781 152.775 174.818 161.985L164.9 151.704C175.001 142.676 184.735 134.241 190.988 129.249L171.405 107.865C165.794 113.61 156.266 122.66 146.005 132.121L115.657 100.684L72.6654 56.1377L56.3806 70.9331L65.7712 81.7162C53.5175 90.6528 38.4465 98.2214 32.9495 92.203C25.8722 84.4747 42.6839 63.1136 55.075 51.8518C67.4662 40.5899 91.2636 25.0877 98.341 32.816C103.265 38.1962 96.1879 50.5751 87.2324 61.4038Z" fill="white" />
                        <path d="M164.311 84.8992C164.311 73.2498 154.806 63.7889 143.102 63.7889V61.5092C154.806 61.5092 164.311 52.0483 164.311 40.3989H166.601C166.601 52.0483 176.106 61.5092 187.81 61.5092V63.7889C176.106 63.7889 166.601 73.2498 166.601 84.8992H164.311Z" fill="white" />
                        <path d="M165.456 40.3989C165.456 52.6867 175.465 62.6491 187.81 62.6491C175.465 62.6491 165.456 72.6115 165.456 84.8992C165.456 72.6115 155.447 62.6491 143.102 62.6491C155.447 62.6491 165.456 52.6867 165.456 40.3989ZM163.166 40.3989C163.166 51.41 154.164 60.3693 143.102 60.3693V64.9288C154.164 64.9288 163.166 73.8881 163.166 84.8992H167.746C167.746 73.8881 176.748 64.9288 187.81 64.9288V60.3693C176.748 60.3693 167.746 51.41 167.746 40.3989H163.166Z" fill="white" />
                    </svg>


                </div>
    );
}
