"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { FaCheck, FaExclamation } from "react-icons/fa";
import { estimateBookingPrice } from "@/app/lib/bookingPricing.mjs";
import { fetchPublicPricing } from "@/app/lib/publicPricesClient";
import { LinkComponent } from "./LinkComponent";

export function PricingSimulator() {
    const t = useTranslations("pricingPage.simulator");
    const locale = useLocale();
    const [players, setPlayers] = useState(4);
    const [payment, setPayment] = useState("cash");
    const [pricing, setPricing] = useState({ prices: [], cashDiscount: null });
    const [loadFailed, setLoadFailed] = useState(false);
    const [loading, setLoading] = useState(true);
    const [copyStatus, setCopyStatus] = useState("");
    const copyTimer = useRef(null);
    const request = useRef(null);

    const loadPricing = useCallback((signal) => fetchPublicPricing(signal)
        .then(result => {
            if (signal.aborted) return;
            setPricing(result);
            setLoadFailed(false);
        }).catch(() => {
            if (!signal.aborted) setLoadFailed(true);
        }).finally(() => {
            if (!signal.aborted) setLoading(false);
        }), []);

    useEffect(() => {
        const controller = new AbortController();
        request.current = controller;
        loadPricing(controller.signal);
        return () => {
            clearTimeout(copyTimer.current);
            request.current?.abort();
        };
    }, [loadPricing]);

    const estimate = estimateBookingPrice(pricing.prices, players, pricing.cashDiscount);
    const cashSelected = payment === "cash";
    const unitPrice = cashSelected ? estimate?.cashUnitPrice : estimate?.unitPrice;
    const total = cashSelected ? estimate?.cashTotal : estimate?.total;
    const savings = estimate?.cashTotal == null ? 0 : Math.round((estimate.total - estimate.cashTotal) * 100) / 100;
    const format = amount => amount == null ? "—" : "$" + new Intl.NumberFormat(locale === "en" ? "en-US" : "es-AR").format(amount);

    function retryPricing() {
        request.current?.abort();
        const controller = new AbortController();
        request.current = controller;
        setLoading(true);
        loadPricing(controller.signal);
    }

    async function copyCode() {
        clearTimeout(copyTimer.current);
        try {
            await navigator.clipboard.writeText(pricing.cashDiscount.code);
            setCopyStatus("copied");
        } catch {
            setCopyStatus("copyError");
        }
        copyTimer.current = setTimeout(() => setCopyStatus(""), 3000);
    }

    return <section className="pricingSimulator" aria-labelledby="pricingSimulatorTitle" aria-busy={loading}>
        <div className="pricingSimulator__people">
            <h2 id="pricingSimulatorTitle">{t("people")}</h2>
            <div className="pricingSimulator__counter">
                <button type="button" aria-label={t("removePerson")} disabled={players <= 2} onClick={() => setPlayers(current => Math.max(2, current - 1))}>−</button>
                <output aria-live="polite" aria-label={t("players")}>{players}</output>
                <button type="button" aria-label={t("addPerson")} disabled={players >= 8} onClick={() => setPlayers(current => Math.min(8, current + 1))}>+</button>
            </div>
        </div>

        <div className="pricingSimulator__payment" role="group" aria-label={t("paymentMethod")}>
            <button type="button" aria-pressed={cashSelected} onClick={() => setPayment("cash")}>{t("cash")}</button>
            <button type="button" aria-pressed={!cashSelected} onClick={() => setPayment("card")}>{t("card")}</button>
        </div>

        <div className="pricingSimulator__estimate" aria-live="polite" aria-atomic="true">
            <p className="pricingSimulator__unit"><strong>{format(unitPrice)}</strong> <span>{t("perPerson")}</span></p>
            <div className="pricingSimulator__total">
                <p>{t("total")} <strong>{format(total)}</strong></p>
                {cashSelected && savings > 0 && <span className="pricingSimulator__saving">{t("savings", { amount: format(savings) })}</span>}
            </div>
        </div>

        {cashSelected && estimate?.cashUnitPrice != null && <div className="pricingSimulator__coupon">
            <p>{t("useCode")} <strong>{pricing.cashDiscount.code}</strong></p>
            <button type="button" onClick={copyCode}>{t(copyStatus === "copied" ? "copied" : "copy")}</button>
            <span className={copyStatus === "copyError" ? "pricingSimulator__copyError" : "pricingSimulator__copyStatus"} role="status">{copyStatus ? t(copyStatus) : ""}</span>
        </div>}

        {(loadFailed || !estimate || (cashSelected && unitPrice == null)) && <div className="pricingSimulator__status" role="status">
            <p>{t(loading ? "loading" : !estimate || loadFailed ? "unavailable" : "cashUnavailable")}</p>
            <button type="button" onClick={retryPricing} disabled={loading}>{t("retry")}</button>
        </div>}

        <div className="pricingSimulator__notices">
            <p className="pricingSimulator__weekdays"><span aria-hidden="true"><FaCheck /></span>{t("weekdays")}</p>
            <p className="pricingSimulator__saturday"><span aria-hidden="true"><FaExclamation /></span>{t("saturday")}</p>
        </div>
        <LinkComponent href="/reservar" className="button-g pricingSimulator__reserve">{t("reserve")}</LinkComponent>
    </section>;
}
