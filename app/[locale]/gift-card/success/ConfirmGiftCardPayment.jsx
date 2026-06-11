"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

const getPaymentIdFromHash = () => {
    if (typeof window === "undefined") return null;

    const hash = window.location.hash.replace(/^#/, "");
    const hashParamsText = hash.includes("?") ? hash.split("?")[1] : hash;
    const hashParams = new URLSearchParams(hashParamsText);

    return hashParams.get("payment_id") || hashParams.get("collection_id");
};

export const ConfirmGiftCardPayment = () => {
    const searchParams = useSearchParams();
    const [status, setStatus] = useState("loading");
    const [message, setMessage] = useState("");

    useEffect(() => {
        document.getElementById("giftCardComponentStep3")?.scrollIntoView();
        const paymentId = searchParams.get("payment_id") || searchParams.get("collection_id") || getPaymentIdFromHash();

        if (!paymentId) {
            setStatus("missing-payment");
            return;
        }

        const confirmGiftCard = async () => {
            try {
                const response = await fetch("/api/confirm-gift-card", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ paymentId }),
                });

                if (!response.ok) {
                    const data = await response.json();
                    setMessage(data?.error || "No pudimos guardar la gift card.");
                    setStatus("error");
                    return;
                }

                setStatus("success");
            } catch (error) {
                setMessage(error.message || "No pudimos guardar la gift card.");
                setStatus("error");
            }
        };

        confirmGiftCard();
    }, [paymentId]);

    if (status === "loading") return <p>Estamos confirmando tu gift card...</p>;
    if (status === "error") return <p>{message || "El pago fue aprobado, pero no pudimos guardar la gift card automaticamente."}</p>;
    if (status === "missing-payment") return <p>No encontramos el identificador del pago.</p>;

    return <p>Tu gift card ya fue registrada.</p>;
};
