"use client";

import { fetchPublicPrices } from "@/app/lib/publicPricesClient";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";

const getPlayersAmount = (playersText = "") => Number(playersText.toString().match(/\d+/)?.[0]) || 0;

const getPriceAmount = (value = "") => {
    const digits = value.toString().replace(/[^\d]/g, "");
    return Number(digits) || 0;
};

const formatUnitPrice = (amount, fallbackPrice, locale) => {
    if (!amount) return fallbackPrice;

    const suffix = fallbackPrice.replace(/^\$ ?[\d.,]+ ?/, "") || (locale === "en" ? "each" : "c/u");
    return `$ ${new Intl.NumberFormat("es-AR").format(amount)} ${suffix}`;
};

export const RecoletaThirdSection = () => {
    const locale = useLocale();
    const t = useTranslations('common.prices');
    const prices = t.raw('items');
    const [precios, setPrecios] = useState([]);

    useEffect(() => {
        let isMounted = true;

        const getPrecios = async () => {
            try {
                const docs = await fetchPublicPrices();

                if (isMounted) {
                    setPrecios(docs);
                }
            } catch {
                if (isMounted) {
                    setPrecios([]);
                }
            }
        };

        getPrecios();

        return () => {
            isMounted = false;
        };
    }, []);

    const preciosByPlayers = useMemo(() => {
        return precios.reduce((acc, precio) => {
            const cantidad = getPriceAmount(precio.cantidad);
            const precioUnitario = getPriceAmount(precio.precio);

            if (cantidad && precioUnitario) {
                acc[cantidad] = precioUnitario;
            }

            return acc;
        }, {});
    }, [precios]);

    return <section id="recoletaThirdSetion">
        <h2>{t('title').split('\n')[0]} <br /> {t('title').split('\n')[1]}</h2>
        <div>
            {prices.map((item) => {
                const price = preciosByPlayers[getPlayersAmount(item.players)];

                return <p key={item.players}>{item.players} <span>{formatUnitPrice(price, item.price, locale)}</span></p>;
            })}
        </div>
        
    </section>
}
