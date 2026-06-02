import { useMemo } from "react";
import { useTranslations } from "next-intl";
import salas from "../data/salas";

export const useTranslatedSalas = () => {
    const t = useTranslations("rooms");

    return useMemo(() => {
        const list = t.raw("list");

        return salas.map((sala, index) => {
            const room = list.find((item) => item.key === sala.key) ?? list[index];

            return {
                ...sala,
                nombre: room?.name ?? sala.key,
                cantidad: room?.players ?? "",
                tiempo: room?.time ?? "",
                dificultad: room?.difficulty ?? "",
            };
        });
    }, [t]);
};
