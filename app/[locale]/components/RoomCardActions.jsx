import { useTranslations } from "next-intl";
import { LinkComponent } from "./LinkComponent";

export const RoomCardActions = ({ roomKey, href }) => {
    const buttons = useTranslations("common.buttons");

    return <div className="roomCardActions" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
        <LinkComponent href={`/reservar?sala=${encodeURIComponent(roomKey)}`}>{buttons("bookRoom")}</LinkComponent>
        <LinkComponent href={href}>{buttons("moreInfo")}</LinkComponent>
    </div>;
};
