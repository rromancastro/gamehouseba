"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

export const ConfirmGiftCardPayment = () => {
    const searchParams = useSearchParams();
    const paymentId = searchParams.get("payment_id") || searchParams.get("collection_id");
    const [status, setStatus] = useState("loading");

    useEffect(() => {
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
                    setStatus("error");
                    return;
                }

                setStatus("success");
            } catch {
                setStatus("error");
            }
        };

        confirmGiftCard();
    }, [paymentId]);

    if (status === "loading") return <p>Estamos confirmando tu gift card...</p>;
    if (status === "error") return <p>El pago fue aprobado, pero no pudimos guardar la gift card automaticamente.</p>;
    if (status === "missing-payment") return <p>No encontramos el identificador del pago.</p>;

    return <p>Tu gift card ya fue registrada.</p>;
};
