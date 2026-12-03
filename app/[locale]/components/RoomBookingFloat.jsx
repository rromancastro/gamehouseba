import Link from "next/link";
import { FaWhatsapp } from "react-icons/fa";
import { getCachedPublicPrices } from "@/app/lib/publicPrices";
import { getPriceForPlayers } from "@/app/lib/bookingPricing.mjs";
import { getLocaleMessages } from "@/app/lib/localeMessages";
import { localizeHref } from "@/app/lib/routes";

export async function RoomBookingFloat({ roomKey, locale }) {
    const messages = getLocaleMessages(locale);
    const labels = messages.rooms.floatingBooking;
    const roomName = messages.rooms.list.find(room => room.key === roomKey)?.name || "The Barber Shop";
    let price = null;
    try {
        price = getPriceForPlayers(await getCachedPublicPrices(), 4, null);
    } catch (error) {
        console.error("No se pudo cargar el precio del flotante de sala.", error);
    }
    const formattedPrice = price == null ? "—" : "$" + new Intl.NumberFormat(locale === "en" ? "en-US" : "es-AR").format(price);
    const whatsappMessage = labels.whatsappMessage.replace("{room}", roomName);
    const nameLength = roomName.length > 23 ? "long" : roomName.length > 17 ? "medium" : "short";

    return <aside className="roomBookingFloat" aria-label={labels.label}>
        <p className="roomBookingFloat__price" aria-label={price == null ? labels.priceUnavailable : undefined}>
            <strong>{formattedPrice}</strong>
            <span>{labels.priceContext}</span>
        </p>
        <a className="roomBookingFloat__whatsapp" href={`https://wa.me/5491164990581?text=${encodeURIComponent(whatsappMessage)}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp: ${roomName}`}>
            <FaWhatsapp aria-hidden="true" />
        </a>
        <Link className={`roomBookingFloat__reserve roomBookingFloat__reserve--${nameLength}`} href={localizeHref(`/reservar?sala=${encodeURIComponent(roomKey)}`, locale)}>
            {labels.reserve} {roomName}
        </Link>
    </aside>;
}
