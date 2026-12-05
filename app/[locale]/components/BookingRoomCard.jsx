"use client";

import Image from "next/image";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { PiMapPinFill, PiMoonStarsFill } from "react-icons/pi";
import { formatBookingCardDay, getNextBookingCardDate, getBookingCardSlotKey, isBookingSlotAvailable } from "@/app/lib/bookingCard.mjs";
import { localizeHref } from "@/app/lib/routes";

export function BookingRoomCard({ product, roomName, siteLabel, capacity, image, imageCount, slots, date, selectedSlot,
    loading, availabilityError, canGoNextDay, onPreviousImage, onNextImage, onSelectSlot, onNextDay, formatTime, isNightSlot }) {
    const t = useTranslations("booking.roomCard");
    const rooms = useTranslations("rooms");
    const locale = useLocale();
    const room = product.localSala;
    const titleKey = `${room?.key}.title`;
    const title = room?.key && rooms.has(titleKey) ? rooms(titleKey) : roomName;
    const availableCount = slots.filter(isBookingSlotAvailable).length;
    const day = formatBookingCardDay(date, locale);
    const nextDay = formatBookingCardDay(getNextBookingCardDate(date), locale);
    const status = loading ? t("loading") : availabilityError ? t("availabilityError")
        : availableCount > 0 ? t("freeSlots", { count: availableCount, date: day }) : t("noSlots", { date: day });
    const photo = <Image src={image} alt={roomName} className={image.endsWith("/el-otro-lado/card.avif") ? "bookingRoomCard__referencePhoto" : undefined} width={421} height={265} sizes="(max-width: 768px) calc(100vw - 32px), 421px" unoptimized={image.startsWith("/reservas/salas/")} />;

    return <article className="bookingRoomCard" data-room={room?.key} aria-label={roomName}>
        <div className="bookingRoomCard__photo">
            {room?.link ? <Link className="bookingRoomCard__photoLink" href={localizeHref(room.link, locale)}>{photo}</Link> : photo}
            {imageCount > 1 && <>
                <button className="bookingRoomCard__previous" type="button" onClick={onPreviousImage} aria-label={t("previousImage")}>
                    <svg width="10" height="18" viewBox="0 0 10 18" fill="none" aria-hidden="true"><path d="M8.5 1.5 1.5 9l7 7.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
                <button className="bookingRoomCard__next" type="button" onClick={onNextImage} aria-label={t("nextImage")}>
                    <svg width="10" height="18" viewBox="0 0 10 18" fill="none" aria-hidden="true"><path d="m1.5 1.5 7 7.5-7 7.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
            </>}
            <div className="bookingRoomCard__caption">
                <h3>{title}</h3>
                <div className="bookingRoomCard__metadata">
                    <p>{t("capacity", { min: capacity.min, max: capacity.max })} · {room?.tiempo || "60 min"}</p>
                    <span aria-hidden="true">·</span>
                    <p className="bookingRoomCard__site"><PiMapPinFill aria-hidden="true" />{siteLabel}</p>
                </div>
            </div>
        </div>
        <div className="bookingRoomCard__body">
            <div className="bookingRoomCard__summary">
                <p role="status">{status}</p>
                <p className="bookingRoomCard__price"><strong>$35.000</strong> <span>{rooms("floatingBooking.priceContext")}</span></p>
            </div>
            {!loading && !availabilityError && <>
                {availableCount > 0 ? <div className="bookingRoomCard__slots" role="group" aria-label={t("slotGroup", { room: roomName, date: day })}>
                    {slots.map(slot => {
                        const available = isBookingSlotAvailable(slot);
                        const productId = product.productId || product.id || product.productCode;
                        const selected = selectedSlot?.productId === productId && getBookingCardSlotKey(selectedSlot) === getBookingCardSlotKey(slot);
                        const night = isNightSlot(slot.startTime);
                        const time = formatTime(slot.startTime);
                        return <button type="button" key={getBookingCardSlotKey(slot)}
                            className={`bookingRoomCard__slot${selected ? " bookingRoomCard__slot--selected" : ""}${night ? " bookingRoomCard__slot--night" : ""}`}
                            disabled={!available} aria-pressed={selected}
                            aria-label={t(night ? "nightSlotLabel" : "slotLabel", { time, status: t(available ? "available" : "unavailable") })}
                            onClick={() => onSelectSlot(slot)}>
                            {night && <PiMoonStarsFill aria-hidden="true" />}{time}
                        </button>;
                    })}
                </div> : <div className="bookingRoomCard__empty">
                    <button type="button" onClick={onNextDay} disabled={!canGoNextDay}>{t("viewNextDay", { date: nextDay })} <span aria-hidden="true">&rarr;</span></button>
                </div>}
            </>}
        </div>
    </article>;
}
