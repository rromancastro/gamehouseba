"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarComponent, PreguntasTurneraComponent, Textura } from ".";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { EmpresasSeventhSection, HomeSeventhSection } from "../sections";
import { FaUsers } from "react-icons/fa";
import { TbClock } from "react-icons/tb";
import { MdOutlineRemoveRedEye } from "react-icons/md";
import { useIsMobile } from "../helpers/useIsMobile";
import { LinkComponent } from "./LinkComponent";
import { useLocale, useTranslations } from "next-intl";
import { useTranslatedSalas } from "../helpers/useTranslatedSalas";
import { getDocuments } from "@/app/lib/firestore";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_REGEX = /^[a-zA-Z\u00C0-\u00FF\s]{3,}$/;
const PHONE_REGEX = /^[0-9]{8,}$/;
const BOOKING_WINDOW_DAYS = 15;

const normalizeText = (value = "") =>
    value
        .toString()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "");

const getArrayPayload = (payload) => {
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.data)) return payload.data;
    if (Array.isArray(payload?.data?.items)) return payload.data.items;
    if (Array.isArray(payload?.items)) return payload.items;
    return [];
};

const getPeopleCategoriesPayload = (payload) => {
    if (Array.isArray(payload?.categories)) return payload.categories;
    return getArrayPayload(payload);
};

const getDayRange = (date) => {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);

    const end = new Date(date);
    end.setDate(end.getDate() + 1);
    end.setHours(2, 0, 0, 0);

    return {
        startTime: start.toISOString(),
        endTime: end.toISOString(),
    };
};

const getDateKey = (date) => {
    const parsedDate = new Date(date);

    return `${parsedDate.getFullYear()}-${String(parsedDate.getMonth() + 1).padStart(2, "0")}-${String(parsedDate.getDate()).padStart(2, "0")}`;
};

const getNormalizedDate = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

const isTrasnocheSlot = (time) => {
    if (!time) return false;

    const date = new Date(time);
    const isWeekendMorning = date.getDay() === 0 || date.getDay() === 6;

    return isWeekendMorning && date.getHours() === 1 && [0, 15].includes(date.getMinutes());
};

const getSlotDisplayDate = (time) => {
    const date = new Date(time);

    if (isTrasnocheSlot(time)) {
        date.setDate(date.getDate() - 1);
    }

    return date;
};

const isSlotInSelectedDate = (slot, selectedDate) => {
    if (!slot?.startTime) return false;

    return getDateKey(getSlotDisplayDate(slot.startTime)) === getDateKey(selectedDate);
};

const formatSlotTime = (time) => {
    if (!time) return "";

    return new Intl.DateTimeFormat("es-AR", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    }).format(new Date(time));
};

const formatSlotTimeLabel = (time) => {
    const formattedTime = formatSlotTime(time);

    if (!formattedTime) return "";

    return isTrasnocheSlot(time) ? `${formattedTime}` : formattedTime;
};

const getDateLocale = (locale) => locale === "en" ? "en-US" : "es-AR";

const formatSlotDate = (time, locale) => {
    if (!time) return "";

    return new Intl.DateTimeFormat(getDateLocale(locale), {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
    }).format(new Date(time));
};

const capitalizeText = (value = "") => value ? value.charAt(0).toUpperCase() + value.slice(1) : "";

const formatPdfTime = (time, locale) => {
    if (!time) return "";

    const date = new Date(time);
    const hours = date.getHours();
    const minutes = date.getMinutes().toString().padStart(2, "0");

    if (locale === "en") {
        const hour12 = hours % 12 || 12;
        return `${hour12}:${minutes} ${hours >= 12 ? "PM" : "AM"}`;
    }

    const hour12 = hours % 12 || 12;
    return `${hour12}:${minutes} ${hours >= 12 ? "pm" : "am"}`;
};

const formatPdfDate = (time, locale) => {
    if (!time) return "";

    const date = new Date(time);

    if (locale === "en") {
        return new Intl.DateTimeFormat("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric",
        }).format(date);
    }

    const weekday = capitalizeText(new Intl.DateTimeFormat("es-AR", { weekday: "long" }).format(date));
    const month = capitalizeText(new Intl.DateTimeFormat("es-AR", { month: "long" }).format(date));

    return `${weekday} ${date.getDate()}, ${month} ${date.getFullYear()}`;
};

const escapeHtml = (value = "") => {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
};

const parsePriceAmount = (value = "") => {
    const digits = value.toString().replace(/[^\d]/g, "");
    return Number(digits) || 0;
};

const parseNumericValue = (value) => {
    if (typeof value === "number") return value;
    if (value === undefined || value === null) return 0;

    const normalizedValue = value.toString().replace(",", ".").replace(/[^\d.-]/g, "");
    return Number(normalizedValue) || 0;
};

const formatPrice = (amount) => {
    return `${new Intl.NumberFormat("es-AR").format(amount)} ARS`;
};

const getProductId = (product) => product?.productId || product?.id || product?.productCode;

const getSlotKey = (slot) => slot?.eventId || slot?.slotId || `${slot?.productId}-${slot?.startTime}`;

const getBookingProductId = (booking) =>
    booking?.productId ||
    booking?.product?.productId ||
    booking?.product?.id ||
    booking?.event?.productId ||
    booking?.slot?.productId;

const getBookingStartTime = (booking) =>
    booking?.startTime ||
    booking?.event?.startTime ||
    booking?.slot?.startTime;

const getBookedSlotsFromBookings = (bookings = [], productIds = []) => {
    return bookings
        .map((booking) => {
            const productId = getBookingProductId(booking);
            const startTime = getBookingStartTime(booking);

            if (!productId || !startTime || !productIds.includes(productId)) return null;

            return {
                ...booking,
                productId,
                startTime,
                numSeatsAvailable: 0,
                slotId: `booked-${booking?.bookingNumber || booking?.id || productId}-${startTime}`,
            };
        })
        .filter(Boolean);
};

const mergeSlotsWithBookedSlots = (slots = [], bookedSlots = []) => {
    const slotsByTime = new Map();

    slots.forEach((slot) => {
        if (!slot?.productId || !slot?.startTime) return;
        slotsByTime.set(`${slot.productId}-${slot.startTime}`, slot);
    });

    bookedSlots.forEach((slot) => {
        if (!slot?.productId || !slot?.startTime) return;
        const key = `${slot.productId}-${slot.startTime}`;

        if (!slotsByTime.has(key)) {
            slotsByTime.set(key, slot);
        }
    });

    return Array.from(slotsByTime.values());
};

const getPeopleCategoryId = (product, categories = []) => {
    const productCategory =
        product?.bookingLimits?.find((limit) => limit?.peopleCategoryId)?.peopleCategoryId ||
        product?.defaultRates?.find((rate) => rate?.peopleCategoryId)?.peopleCategoryId;

    if (productCategory) return productCategory;

    const settingsCategory = categories.find((category) => category?.peopleCategoryId || category?.id);
    return settingsCategory?.peopleCategoryId || settingsCategory?.id || null;
};

const getBookeoErrorMessage = (payload) => {
    const details = payload?.details;

    if (payload?.status === 429) {
        return "Bookeo esta recibiendo demasiadas consultas. Reintentando en unos segundos.";
    }

    if (typeof details === "string") return details;
    if (details?.message) return details.message;
    if (details?.error) return details.error;
    if (Array.isArray(details?.validationErrors)) {
        return details.validationErrors.map((error) => error.message || error.code).filter(Boolean).join(" ");
    }

    return payload?.message || payload?.error || "No se pudo crear la reserva en Bookeo.";
};

const isBookeoRateLimitError = (error) => error?.status === 429 || String(error?.message || "").includes("429");

const isPermissionDeniedError = (error) => error?.code === "permission-denied";

const getSalaCarouselImages = (image = "") => {
    if (!image) return ["/salas/operacion-medellin/1.avif"];

    const basePath = image.replace(/\/\d+\.(png|avif)$/, "");
    return [2, 3, 4].map((imageNumber) => `${basePath}/${imageNumber}.avif`);
};

const salaAliases = {
    operacionMedellin: [
        "operacion medellin",
        "operation medellin",
        "operacion medellín",
    ],
    elOtroLado: [
        "el otro lado",
        "the upside down",
        "upside down",
        "stranger",
    ],
    laGranEstafa: [
        "la gran estafa",
        "the big heist",
        "big heist",
    ],
    infiltrados: [
        "infiltrados",
        "infiltrados en la casa blanca",
        "white house infiltration",
        "infiltration",
    ],
    paranaAirlines: [
        "parana airlines",
        "paraná airlines",
    ],
    guardian: [
        "guardian",
        "el guardian de la noche",
        "el guardián de la noche",
        "the dark knight",
        "dark knight",
    ],
    theBarberShop: [
        "the barber shop",
        "barber shop",
    ],
};

const getCapacityRange = (value = "") => {
    const [min, max] = value.toString().match(/\d+/g)?.map(Number) || [];

    return {
        min: min || 1,
        max: max || 12,
    };
};

const getPriceAmount = (slot, fallbackAmount) => {
    const priceCandidates = [
        slot?.price?.amount,
        slot?.price?.total,
        slot?.price,
        slot?.unitPrice?.amount,
        slot?.totalPrice?.amount,
        slot?.pricing?.price?.amount,
    ];

    const price = priceCandidates.find((candidate) => {
        if (candidate === undefined || candidate === null) return false;
        return typeof candidate === "number" ? candidate > 0 : parsePriceAmount(candidate) > 0;
    });

    if (typeof price === "number") return price;
    return price ? parsePriceAmount(price) : fallbackAmount;
};

const getPriceForPlayers = (precios = [], cantidadJugadores, fallbackAmount) => {
    if (!precios.length) return fallbackAmount;

    const normalizedPrices = precios
        .map((precio) => ({
            cantidad: parsePriceAmount(precio.cantidad),
            precio: parsePriceAmount(precio.precio),
        }))
        .filter((precio) => precio.cantidad > 0 && precio.precio > 0)
        .sort((a, b) => a.cantidad - b.cantidad);

    const exactPrice = normalizedPrices.find((precio) => precio.cantidad === cantidadJugadores);
    if (exactPrice) return exactPrice.precio;

    const lowerPrice = normalizedPrices.filter((precio) => precio.cantidad <= cantidadJugadores).at(-1);
    if (lowerPrice) return lowerPrice.precio;

    return normalizedPrices[0]?.precio || fallbackAmount;
};

const getDiscountAmount = (totalAmount, discountConfig, cantidadJugadores) => {
    if (!discountConfig?.discountValue) return 0;

    if (discountConfig.discountType === "percentage") {
        return Math.round(totalAmount * (discountConfig.discountValue / 100));
    }

    if (discountConfig.discountType === "perPlayer") {
        return Math.min(totalAmount, discountConfig.discountValue * cantidadJugadores);
    }

    return Math.min(totalAmount, discountConfig.discountValue);
};

const getMoneyAmount = (money) => {
    if (money === undefined || money === null) return 0;
    if (typeof money === "number") return money;

    const amount = money.amount ?? money.total ?? money.value ?? money;
    return parseNumericValue(amount);
};

const getHoldId = (hold) => {
    if (hold?.id) return hold.id;
    if (!hold?.location) return "";

    return hold.location.split("/").filter(Boolean).at(-1) || "";
};

const getDiscountMessages = (locale) => {
    if (locale === "en") {
        return {
            empty: "Enter a promo code.",
            invalid: "The code entered is not valid.",
            applied: "Code applied successfully.",
            error: "The code could not be validated.",
        };
    }

    return {
        empty: "Ingresa un codigo promocional.",
        invalid: "El codigo ingresado no es valido.",
        applied: "Codigo aplicado correctamente.",
        error: "No se pudo validar el codigo.",
    };
};

const getPdfCopy = (locale) => {
    if (locale === "en") {
        return {
            title: "RESERVATION\nCONFIRMED",
            bookingNumber: "Booking number:",
            finalPrice: "Final price:",
            price: "Price:",
        };
    }

    return {
        title: "RESERVA\nCONFIRMADA",
        bookingNumber: "Numero de reserva:",
        finalPrice: "Precio final:",
        price: "Precio:",
    };
};

const getBookingNumberFromLocation = (location = "") => {
    if (!location) return "";

    const parts = String(location).split("/").filter(Boolean);
    return parts[parts.length - 1] || "";
};

const getReservationNumber = (createdBooking, selectedSlot, fallbackNumber) => {
    const candidates = [
        createdBooking?.bookingNumber,
        createdBooking?.booking?.bookingNumber,
        createdBooking?.id,
        createdBooking?.booking?.id,
        getBookingNumberFromLocation(createdBooking?.location),
        selectedSlot?.bookingNumber,
        selectedSlot?.eventId,
        selectedSlot?.slotId,
        fallbackNumber,
        "RESERVA-CONFIRMADA",
    ];

    return candidates.find((candidate) => candidate !== undefined && candidate !== null && String(candidate).trim()) || "RESERVA-CONFIRMADA";
};

const getPrintableReservationHtml = ({
    basePrice,
    discountCode,
    finalPrice,
    locale,
    logoUrl,
    reservationNumber,
    roomName,
    siteLabel,
    slotDate,
    slotTime,
}) => {
    const copy = getPdfCopy(locale);
    const safeDiscountCode = escapeHtml(discountCode);

    return `<!doctype html>
<html lang="${locale}">
<head>
    <meta charset="utf-8" />
    <title>${escapeHtml(copy.title.replace("\n", " "))}</title>
    <style>
        @page {
            size: 493px 625px;
            margin: 0;
        }

        * {
            box-sizing: border-box;
        }

        html,
        body {
            margin: 0;
            min-height: 100%;
            background: #FFFFFF;
        }

        body {
            display: flex;
            align-items: center;
            justify-content: center;
            color: #080018;
            font-family: Arial, Helvetica, sans-serif;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
        }

        .booking-pdf {
            width: 485px;
            min-height: 617px;
            margin: 4px;
            padding: 50px 52px 45px;
            border-radius: 21px;
            background: #FF9669;
            display: flex;
            flex-direction: column;
            align-items: center;
        }

        .booking-pdf__title {
            margin: 0;
            color: #080018;
            text-align: center;
            white-space: pre-line;
            font-family: "Arial Black", Impact, Arial, Helvetica, sans-serif;
            font-size: 36px;
            line-height: 1.05;
            font-weight: 900;
            letter-spacing: -1px;
        }

        .booking-pdf__room-row {
            width: 100%;
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 24px;
            margin-top: 31px;
            color: #080018;
            font-size: 15px;
            line-height: 1;
            font-weight: 800;
        }

        .booking-pdf__room {
            text-transform: uppercase;
            font-weight: 900;
        }

        .booking-pdf__site {
            display: flex;
            align-items: center;
            gap: 6px;
            white-space: nowrap;
        }

        .booking-pdf__slot {
            width: 381px;
            min-height: 58px;
            margin-top: 31px;
            padding: 8px 18px;
            border-radius: 24px;
            background: #FFFFFF;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            color: #080018;
            font-size: 14px;
            font-weight: 800;
        }

        .booking-pdf__slot-time {
            display: flex;
            align-items: center;
            gap: 10px;
            flex: 0 0 auto;
            white-space: nowrap;
        }

        .booking-pdf__date {
            max-width: 136px;
            line-height: 1.15;
            text-align: right;
            white-space: normal;
        }

        .booking-pdf__number-label {
            margin: 24px 0 0;
            font-size: 16px;
            line-height: 1;
            font-weight: 500;
        }

        .booking-pdf__number {
            min-width: 226px;
            margin-top: 13px;
            padding: 7px 24px;
            border-radius: 24px;
            background: #C6F23F;
            color: #080018;
            text-align: center;
            font-family: "Arial Black", Arial, Helvetica, sans-serif;
            font-size: 24px;
            line-height: 1.05;
            font-weight: 900;
        }

        .booking-pdf__price {
            margin: 24px 0 0;
            font-size: 16px;
            line-height: 1;
            font-weight: 500;
        }

        .booking-pdf__price strong {
            font-weight: 900;
        }

        .booking-pdf__discount {
            margin-top: 23px;
            padding: 8px 15px;
            border: 2px solid #080018;
            border-radius: 20px;
            display: ${safeDiscountCode ? "flex" : "none"};
            align-items: center;
            gap: 10px;
            color: #080018;
            font-size: 10px;
            line-height: 1;
            font-weight: 600;
        }

        .booking-pdf__final {
            margin: 26px 0 0;
            font-size: 16px;
            line-height: 1;
            font-weight: 500;
        }

        .booking-pdf__final strong {
            font-weight: 900;
        }

        .booking-pdf__logo {
            width: 164px;
            height: auto;
            margin-top: 29px;
            display: block;
        }

        @media print {
            html,
            body {
                width: 493px;
                height: 625px;
            }

            .booking-pdf {
                margin: 4px;
                break-inside: avoid;
            }
        }
    </style>
</head>
<body>
    <main class="booking-pdf">
        <h1 class="booking-pdf__title">${escapeHtml(copy.title)}</h1>
        <section class="booking-pdf__room-row">
            <span class="booking-pdf__room">${escapeHtml(roomName)}</span>
            <span class="booking-pdf__site">${escapeHtml(siteLabel)}
                <svg width="18" height="21" viewBox="0 0 22 26" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <path d="M18.2082 3.073C14.0429 -1.02433 7.28955 -1.02433 3.12422 3.073C2.13526 4.03918 1.34943 5.19331 0.812907 6.46755C0.276384 7.74178 0 9.11042 0 10.493C0 11.8756 0.276384 13.2442 0.812907 14.5185C1.34943 15.7927 2.13526 16.9468 3.12422 17.913L10.6656 25.333L18.2082 17.913C19.1972 16.9468 19.983 15.7927 20.5195 14.5185C21.0561 13.2442 21.3324 11.8756 21.3324 10.493C21.3324 9.11042 21.0561 7.74178 20.5195 6.46755C19.983 5.19331 19.1972 4.03918 18.2082 3.073ZM10.6656 13.9997C9.77489 13.9997 8.93889 13.653 8.30822 13.0237C7.68389 12.398 7.33325 11.5502 7.33325 10.6663C7.33325 9.78245 7.68389 8.93467 8.30822 8.309C8.93755 7.67967 9.77489 7.333 10.6656 7.333C11.5562 7.333 12.3936 7.67967 13.0229 8.309C13.6472 8.93467 13.9979 9.78245 13.9979 10.6663C13.9979 11.5502 13.6472 12.398 13.0229 13.0237C12.3936 13.653 11.5562 13.9997 10.6656 13.9997Z" fill="#080018" />
                </svg>
            </span>
        </section>
        <section class="booking-pdf__slot">
            <span class="booking-pdf__slot-time">
                <svg width="18" height="18" viewBox="0 0 22 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <path d="M11.0015 0C17.0776 0 22.003 4.92537 22.003 11.0015C22.003 17.0776 17.0776 22.003 11.0015 22.003C4.92537 22.003 0 17.0776 0 11.0015C0 4.92537 4.92537 0 11.0015 0ZM11.0015 2.2003C8.66728 2.2003 6.42866 3.12757 4.77811 4.77811C3.12757 6.42866 2.2003 8.66728 2.2003 11.0015C2.2003 13.3357 3.12757 15.5743 4.77811 17.2249C6.42866 18.8754 8.66728 19.8027 11.0015 19.8027C13.3357 19.8027 15.5743 18.8754 17.2249 17.2249C18.8754 15.5743 19.8027 13.3357 19.8027 11.0015C19.8027 8.66728 18.8754 6.42866 17.2249 4.77811C15.5743 3.12757 13.3357 2.2003 11.0015 2.2003ZM11.0015 4.4006C11.271 4.40064 11.531 4.49956 11.7324 4.67862C11.9338 4.85768 12.0624 5.10442 12.0939 5.37203L12.1016 5.50075V10.546L15.0798 13.5241C15.2771 13.7221 15.3916 13.9878 15.4001 14.2672C15.4087 14.5465 15.3105 14.8187 15.1257 15.0284C14.9408 15.238 14.6831 15.3694 14.4048 15.3959C14.1266 15.4224 13.8487 15.342 13.6276 15.1711L13.5241 15.0798L10.2237 11.7793C10.0527 11.6082 9.94289 11.3855 9.91125 11.1456L9.90135 11.0015V5.50075C9.90135 5.20897 10.0173 4.92914 10.2236 4.72283C10.4299 4.51651 10.7097 4.4006 11.0015 4.4006Z" fill="#080018" />
                </svg>
                ${escapeHtml(slotTime)}
            </span>
            <span class="booking-pdf__date">${escapeHtml(slotDate)}</span>
        </section>
        <p class="booking-pdf__number-label">${escapeHtml(copy.bookingNumber)}</p>
        <p class="booking-pdf__number">${escapeHtml(reservationNumber)}</p>
        <p class="booking-pdf__price">${escapeHtml(copy.price)} <strong>${escapeHtml(basePrice)}</strong></p>
        <p class="booking-pdf__discount">${safeDiscountCode}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <path d="M17.1585 6.84369C16.7686 6.4536 16.5403 5.93069 16.5192 5.37951C16.4982 4.82834 16.686 4.28955 17.0451 3.87088C17.0748 3.83606 17.0902 3.7913 17.0883 3.74557C17.0864 3.69985 17.0673 3.65653 17.0348 3.62431L14.9662 1.55338C14.932 1.5192 14.8856 1.5 14.8373 1.5C14.7889 1.5 14.7426 1.5192 14.7084 1.55338L11.4112 4.85056C11.2895 4.97217 11.1979 5.12047 11.1435 5.28369C11.0894 5.44727 10.9978 5.59599 10.8762 5.71804C10.7546 5.84009 10.6062 5.93211 10.4428 5.98681C10.2794 6.04123 10.131 6.13286 10.0092 6.25447L1.55338 14.7084C1.5192 14.7426 1.5 14.7889 1.5 14.8373C1.5 14.8856 1.5192 14.932 1.55338 14.9662L3.62197 17.0348C3.65419 17.0673 3.6975 17.0864 3.74323 17.0883C3.78895 17.0902 3.83371 17.0748 3.86853 17.0451C4.28711 16.6856 4.82603 16.4975 5.37739 16.5184C5.92875 16.5393 6.45187 16.7677 6.84203 17.1579C7.23218 17.548 7.46057 18.0711 7.48148 18.6225C7.50239 19.1739 7.31427 19.7128 6.95478 20.1313C6.92508 20.1662 6.90964 20.2109 6.91155 20.2567C6.91347 20.3024 6.93259 20.3457 6.9651 20.3779L9.03369 22.4465C9.06788 22.4807 9.11425 22.4999 9.1626 22.4999C9.21094 22.4999 9.25731 22.4807 9.2915 22.4465L17.7478 13.9907C17.8694 13.8689 17.961 13.7204 18.0154 13.5571C18.0696 13.3935 18.1611 13.2448 18.2827 13.1228C18.4044 13.0007 18.5528 12.9087 18.7162 12.854C18.8794 12.7997 19.0277 12.708 19.1493 12.5863L22.4465 9.28916C22.4807 9.25496 22.4999 9.2086 22.4999 9.16025C22.4999 9.11191 22.4807 9.06554 22.4465 9.03135L20.3779 6.96275C20.3457 6.93025 20.3024 6.91112 20.2567 6.90921C20.2109 6.9073 20.1662 6.92274 20.1313 6.95244C19.7133 7.31215 19.1748 7.50078 18.6236 7.48061C18.0725 7.46045 17.5492 7.23298 17.1585 6.84369Z" stroke="#080018" stroke-miterlimit="10" />
                <path d="M11.7422 6.58348L10.9683 5.80957M13.8056 8.64691L13.2895 8.13129M15.869 10.7108L15.3534 10.1947M18.1908 13.0321L17.4169 12.2582" stroke="#080018" stroke-miterlimit="10" stroke-linecap="round" />
            </svg>
        </p>
        <p class="booking-pdf__final">${escapeHtml(copy.finalPrice)} <strong>${escapeHtml(finalPrice)}</strong></p>
        <img class="booking-pdf__logo" src="${escapeHtml(logoUrl)}" alt="Game House" />
    </main>
</body>
</html>`;
};

const createReservationPdfElement = ({
    basePrice,
    discountCode,
    finalPrice,
    locale,
    logoUrl,
    reservationNumber,
    roomName,
    siteLabel,
    slotDate,
    slotTime,
}) => {
    const copy = getPdfCopy(locale);
    const hasDiscountCode = Boolean(discountCode);
    const wrapper = document.createElement("div");

    wrapper.style.position = "fixed";
    wrapper.style.left = "-10000px";
    wrapper.style.top = "0";
    wrapper.style.width = "493px";
    wrapper.style.height = "625px";
    wrapper.style.background = "#9D9D9D";
    wrapper.style.pointerEvents = "none";

    wrapper.innerHTML = `
        <style>
            @font-face {
                font-family: "VastagoPdf";
                src: url("/fonts/VastagoGrotesk-Bold.otf") format("opentype");
                font-weight: 800;
            }

            @font-face {
                font-family: "VastagoPdf";
                src: url("/fonts/VastagoGrotesk-Heavy.otf") format("opentype");
                font-weight: 900;
            }

            .booking-download-pdf,
            .booking-download-pdf * {
                box-sizing: border-box;
                color: #080018 !important;
            }

            .booking-download-pdf {
                width: 485px;
                height: 617px;
                margin: 4px;
                padding: 50px 52px 45px;
                border-radius: 21px;
                background: #FF9669;
                color: #080018;
                display: flex;
                flex-direction: column;
                align-items: center;
                font-family: Arial, Helvetica, sans-serif;
            }

            .booking-download-pdf__title {
                margin: 0;
                color: #080018;
                text-align: center;
                white-space: pre-line;
                font-family: "VastagoPdf", "Arial Black", Impact, Arial, sans-serif;
                font-size: ${locale === "en" ? "34px" : "36px"};
                line-height: 0.95;
                font-weight: 900;
                letter-spacing: 0;
            }

            .booking-download-pdf__room-row {
                width: 100%;
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 18px;
                margin-top: 31px;
                font-size: 15px;
                line-height: 1;
                font-weight: 800;
            }

            .booking-download-pdf__room {
                max-width: 210px;
                font-family: "VastagoPdf", Arial, sans-serif;
                font-weight: 800;
                text-transform: uppercase;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }

            .booking-download-pdf__site {
                display: flex;
                align-items: center;
                gap: 8px;
                white-space: nowrap;
                font-size: 13px;
                font-weight: 800;
            }

            .booking-download-pdf__pin {
                position: relative;
                width: 17px;
                height: 17px;
                border-radius: 50% 50% 50% 0;
                background: #080018;
                transform: rotate(-45deg);
                flex: 0 0 auto;
            }

            .booking-download-pdf__pin::after {
                content: "";
                position: absolute;
                width: 5px;
                height: 5px;
                left: 6px;
                top: 6px;
                border-radius: 50%;
                background: #FF9669;
            }

            .booking-download-pdf__slot {
                width: 381px;
                min-height: 58px;
                margin-top: 31px;
                padding: 8px 18px;
                border-radius: 24px;
                background: #FFFFFF;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                font-size: 14px;
                font-weight: 800;
            }

            .booking-download-pdf__slot-time {
                display: flex;
                align-items: center;
                gap: 10px;
                flex: 0 0 auto;
                white-space: nowrap;
            }

            .booking-download-pdf__clock {
                position: relative;
                width: 18px;
                height: 18px;
                border: 2px solid #080018;
                border-radius: 50%;
                flex: 0 0 auto;
            }

            .booking-download-pdf__clock::before {
                content: "";
                position: absolute;
                width: 2px;
                height: 6px;
                left: 7px;
                top: 3px;
                background: #080018;
            }

            .booking-download-pdf__clock::after {
                content: "";
                position: absolute;
                width: 6px;
                height: 2px;
                left: 8px;
                top: 8px;
                background: #080018;
                transform: rotate(35deg);
                transform-origin: left center;
            }

            .booking-download-pdf__date {
                max-width: 136px;
                line-height: 1.15;
                text-align: right;
                white-space: normal;
            }

            .booking-download-pdf__number-label {
                margin: 24px 0 0;
                font-size: 16px;
                line-height: 1;
                font-weight: 500;
            }

            .booking-download-pdf__number {
                min-width: 226px;
                min-height: 43px;
                margin: 13px 0 0;
                padding: 7px 24px 5px;
                border-radius: 24px;
                background: #C6F23F;
                color: #080018;
                text-align: center;
                font-family: "VastagoPdf", "Arial Black", Impact, Arial, sans-serif;
                font-size: 24px;
                line-height: 1.1;
                font-weight: 900;
            }

            .booking-download-pdf__price,
            .booking-download-pdf__final {
                margin: 24px 0 0;
                font-size: 16px;
                line-height: 1;
                font-weight: 500;
            }

            .booking-download-pdf__price strong,
            .booking-download-pdf__final strong {
                font-weight: 900;
            }

            .booking-download-pdf__discount {
                margin-top: 20px;
                padding: 8px 13px;
                border: 2px solid #080018;
                border-radius: 20px;
                display: ${hasDiscountCode ? "flex" : "none"};
                align-items: center;
                gap: 10px;
                font-size: 10px;
                line-height: 1;
                font-weight: 600;
            }

            .booking-download-pdf__ticket {
                width: 18px;
                height: 11px;
                border: 1px solid #080018;
                border-radius: 3px;
                transform: rotate(-40deg);
                flex: 0 0 auto;
            }

            .booking-download-pdf__final {
                margin-top: ${hasDiscountCode ? "20px" : "31px"};
            }

            .booking-download-pdf__logo {
                width: 164px;
                max-height: 64px;
                height: auto;
                margin-top: ${hasDiscountCode ? "20px" : "35px"};
                display: block;
                object-fit: contain;
            }
        </style>
        <main class="booking-download-pdf">
            <h1 class="booking-download-pdf__title">${escapeHtml(copy.title)}</h1>
            <section class="booking-download-pdf__room-row">
                <span class="booking-download-pdf__room">${escapeHtml(roomName)}</span>
                <span class="booking-download-pdf__site">${escapeHtml(siteLabel)}<span class="booking-download-pdf__pin"></span></span>
            </section>
            <section class="booking-download-pdf__slot">
                <span class="booking-download-pdf__slot-time"><span class="booking-download-pdf__clock"></span>${escapeHtml(slotTime)}</span>
                <span class="booking-download-pdf__date">${escapeHtml(slotDate)}</span>
            </section>
            <p class="booking-download-pdf__number-label">${escapeHtml(copy.bookingNumber)}</p>
            <p class="booking-download-pdf__number">${escapeHtml(reservationNumber)}</p>
            <p class="booking-download-pdf__price">${escapeHtml(copy.price)} <strong>${escapeHtml(basePrice)}</strong></p>
            <p class="booking-download-pdf__discount">${escapeHtml(String(discountCode).toUpperCase())}<span class="booking-download-pdf__ticket"></span></p>
            <p class="booking-download-pdf__final">${escapeHtml(copy.finalPrice)} <strong>${escapeHtml(finalPrice)}</strong></p>
            <img class="booking-download-pdf__logo" src="${escapeHtml(logoUrl)}" alt="Game House" />
        </main>
    `;

    return wrapper;
};

const downloadReservationPdf = async ({
    basePrice,
    discountCode,
    finalPrice,
    locale,
    logoUrl,
    reservationNumber,
    roomName,
    siteLabel,
    slotDate,
    slotTime,
}) => {
    const [{ jsPDF }, html2canvasModule] = await Promise.all([
        import("jspdf"),
        import("html2canvas"),
    ]);
    const html2canvas = html2canvasModule.default;
    const doc = new jsPDF({
        orientation: "portrait",
        unit: "px",
        format: [493, 625],
        compress: true,
    });

    const pdfElement = createReservationPdfElement({
        basePrice,
        discountCode,
        finalPrice,
        locale,
        logoUrl,
        reservationNumber,
        roomName,
        siteLabel,
        slotDate,
        slotTime,
    });

    document.body.appendChild(pdfElement);

    try {
        await document.fonts?.ready;

        const logoImage = pdfElement.querySelector("img");
        if (logoImage && !logoImage.complete) {
            await new Promise((resolve) => {
                logoImage.onload = resolve;
                logoImage.onerror = resolve;
            });
        }

        const canvas = await html2canvas(pdfElement, {
            backgroundColor: "#9D9D9D",
            scale: 2,
            useCORS: true,
            width: 493,
            height: 625,
            windowWidth: 493,
            windowHeight: 625,
        });

        doc.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, 493, 625);
    } finally {
        pdfElement.remove();
    }

    const safeReservationNumber = String(reservationNumber).replace(/[^a-z0-9-]/gi, "");
    doc.save(`reserva-game-house-${safeReservationNumber || "confirmada"}.pdf`);
};

export const TurneraComponent = () => {
    const locale = useLocale();
    const searchParams = useSearchParams();
    const t = useTranslations('booking');
    const theBarberShop = useTranslations('rooms.theBarberShop');
    const header = t.raw('header');
    const roomCard = t.raw('roomCard');
    const detail = t.raw('detail');
    const confirmation = t.raw('confirmation');
    const errors = useTranslations('giftCard.form.errors');
    const commonButtons = useTranslations('common.buttons');
    const commonCards = useTranslations('common.cards');
    const salas = useTranslatedSalas();
    const selectedSalaQuery = searchParams.get("sala");
    const selectedSedeQuery = searchParams.get("sede");
    const discountMessages = getDiscountMessages(locale);
    const requestedSede = useMemo(() => {
        const normalizedSedeQuery = normalizeText(selectedSedeQuery || "");

        return ["recoleta", "palermo"].includes(normalizedSedeQuery) ? normalizedSedeQuery : null;
    }, [selectedSedeQuery]);

    const isMobile = useIsMobile(901);
    const isMobileStep3 = useIsMobile(961);
    const isMobileNavStep1 = useIsMobile(769);

    const [showCalendar, setShowCalendar] = useState(false);
    const [showHorarios, setShowHorarios] = useState(false);
    const [showCantidadJugadores, setShowCantidadJugadores] = useState(false);
    const [showIngresarCodigo, setShowIngresarCodigo] = useState(false);
    const [carouselIndexes, setCarouselIndexes] = useState({});

    const [sedeSeleccionada, setSedeSeleccionada] = useState('recoleta');

    const [fechaSeleccionada, setFechaSeleccionada] = useState(new Date());
    const [bookeoProducts, setBookeoProducts] = useState([]);
    const [bookeoSlots, setBookeoSlots] = useState([]);
    const [peopleCategories, setPeopleCategories] = useState([]);
    const [precios, setPrecios] = useState([]);
    const [selectedSlot, setSelectedSlot] = useState(null);
    const [isLoadingProducts, setIsLoadingProducts] = useState(true);
    const [isLoadingSlots, setIsLoadingSlots] = useState(false);
    const [isLoadingPrices, setIsLoadingPrices] = useState(true);
    const [isCreatingBooking, setIsCreatingBooking] = useState(false);
    const [isApplyingDiscount, setIsApplyingDiscount] = useState(false);
    const [bookeoError, setBookeoError] = useState("");
    const [bookingDateError, setBookingDateError] = useState("");
    const cardsContainerRef = useRef(null);
    const choiceOptionsRef = useRef(null);
    const lastSuccessfulSlotsRef = useRef([]);
    const [discountMessage, setDiscountMessage] = useState("");
    const [createdBooking, setCreatedBooking] = useState(null);
    const [nombreApellido, setNombreApellido] = useState('');
    const [apellido, setApellido] = useState('');
    const [email, setEmail] = useState('');
    const [telefono, setTelefono] = useState('');
    const [cantidadJugadores, setCantidadJugadores] = useState(1);
    const [codigoDescuento, setCodigoDescuento] = useState("");
    const [descuentoAplicado, setDescuentoAplicado] = useState(null);
    const [bookingChoiceAnswers, setBookingChoiceAnswers] = useState({});
    const [openChoiceOption, setOpenChoiceOption] = useState(null);
    const [aceptaTerminos, setAceptaTerminos] = useState(false);
    const [dataError, setDataError] = useState({
        nombreApellido: false,
        apellido: false,
        email: false,
        telefono: false,
        aceptaTerminos: false,
    });

    const [step, setStep] = useState(1);

    useEffect(() => {
        if (step !== 2 && step !== 3) return;

        const frameId = window.requestAnimationFrame(() => {
            document.getElementById(`turneraStep${step}`)?.scrollIntoView({
                behavior: "smooth",
                block: "start",
            });
        });

        return () => window.cancelAnimationFrame(frameId);
    }, [step]);

    const fechaMaximaReserva = useMemo(() => {
        const fecha = getNormalizedDate(new Date());
        fecha.setDate(fecha.getDate() + BOOKING_WINDOW_DAYS);
        return fecha;
    }, []);

    const estaEnFechaActual = getNormalizedDate(fechaSeleccionada).getTime() <= getNormalizedDate(new Date()).getTime();
    const estaFueraDelRangoReserva = useCallback((fecha) => {
        const fechaNormalizada = getNormalizedDate(fecha);
        const hoy = getNormalizedDate(new Date());

        return fechaNormalizada.getTime() < hoy.getTime() || fechaNormalizada.getTime() > fechaMaximaReserva.getTime();
    }, [fechaMaximaReserva]);
    const mostrarErrorFechaReserva = useCallback(() => {
        setBookingDateError(t('bookingWindowMessage'));
    }, [t]);
    const validarFechaReserva = useCallback((fecha) => {
        if (estaFueraDelRangoReserva(fecha)) {
            mostrarErrorFechaReserva();
            setShowCalendar(false);
            return true;
        }

        setBookingDateError("");
        return false;
    }, [estaFueraDelRangoReserva, mostrarErrorFechaReserva]);

    const formatearFechaSeleccionada = (fecha) => {
        return new Intl.DateTimeFormat(getDateLocale(locale), {
            weekday: "long",
            day: "numeric",
            month: "long",
        }).format(fecha);
    };

    const diaSiguiente = () => {
        setFechaSeleccionada(prevFecha => {
            const fecha = new Date(prevFecha);
            fecha.setDate(fecha.getDate() + 1);

            if (estaFueraDelRangoReserva(fecha)) {
                mostrarErrorFechaReserva();
                return prevFecha;
            }

            setBookingDateError("");
            return fecha;
        });
    }

    const diaAnterior = () => {
        setFechaSeleccionada(prevFecha => {
            if (getNormalizedDate(prevFecha).getTime() <= getNormalizedDate(new Date()).getTime()) return prevFecha;

            const fecha = new Date(prevFecha);
            fecha.setDate(fecha.getDate() - 1);
            setBookingDateError("");
            return fecha;
        });
    }

    const aumentarCantidadJugadores = () => {
        setCantidadJugadores(prevCantidad => Math.min(prevCantidad + 1, selectedCapacity.max));
    }

    const reducirCantidadJugadores = () => {
        if (cantidadJugadores <= selectedCapacity.min) return;
        setCantidadJugadores(prevCantidad => prevCantidad - 1);
    }


    const turneraSalas = useMemo(() => {
        const hasTheBarberShop = salas.some((sala) => sala.key === "theBarberShop");

        if (hasTheBarberShop) return salas;

        return [
            ...salas,
            {
                key: "theBarberShop",
                nombre: theBarberShop('title').replace(/\n/g, " "),
                cantidad: theBarberShop('players'),
                tiempo: "60 min",
                dificultad: theBarberShop('difficulty.score'),
                imagen: "/salas/the-barber-shop/1.avif",
                link: "/new-york/the-barber-shop",
                textura: "ondas-naranja-verde",
                sede: "palermo",
            },
        ];
    }, [salas, theBarberShop]);

    const requestedSala = useMemo(() => {
        if (!selectedSalaQuery) return null;

        const normalizedSalaQuery = normalizeText(selectedSalaQuery);

        return turneraSalas.find((sala) => normalizeText(sala.key) === normalizedSalaQuery) || null;
    }, [selectedSalaQuery, turneraSalas]);

    const salasRandom = useMemo(() => {
        return turneraSalas
            .filter(sala => sala.key !== 'operacionMedellin')
            .sort((a, b) => a.key.localeCompare(b.key))
            .slice(0, 3);
    }, [turneraSalas]);

    const salasByName = useMemo(() => {
        return turneraSalas.reduce((acc, sala) => {
            acc[normalizeText(sala.nombre)] = sala;
            acc[normalizeText(sala.key)] = sala;
            salaAliases[sala.key]?.forEach((alias) => {
                acc[normalizeText(alias)] = sala;
            });
            return acc;
        }, {});
    }, [turneraSalas]);

    const getSalaForProduct = useCallback((product) => {
        const productName = normalizeText(product?.name);
        const productCode = normalizeText(product?.productCode);

        return salasByName[productName] || salasByName[productCode] || null;
    }, [salasByName]);

    useEffect(() => {
        const nextSede = requestedSala?.sede || requestedSede;
        if (!nextSede) return;

        setSedeSeleccionada(nextSede);
    }, [requestedSala, requestedSede]);

    const productsToRender = useMemo(() => {
        return bookeoProducts
            .filter((product) => product?.shownToCustomers !== false)
            .filter((product) => product?.apiBookingsAllowed !== false)
            .map((product) => ({
                ...product,
                localSala: getSalaForProduct(product),
            }))
            .filter((product) => !product.localSala || product.localSala.sede === sedeSeleccionada)
            .filter((product) => !requestedSala || product.localSala?.key === requestedSala.key)
            .sort((a, b) => (a.localSala?.nombre || a.name || "").localeCompare(b.localSala?.nombre || b.name || ""));
    }, [bookeoProducts, getSalaForProduct, requestedSala, sedeSeleccionada]);

    const slotsByProductId = useMemo(() => {
        return bookeoSlots.reduce((acc, slot) => {
            if (!slot?.productId || !slot?.startTime) return acc;
            if (!isSlotInSelectedDate(slot, fechaSeleccionada)) return acc;

            acc[slot.productId] = [...(acc[slot.productId] || []), slot];
            return acc;
        }, {});
    }, [bookeoSlots, fechaSeleccionada]);

    const productIdsToFetchKey = useMemo(() => {
        return productsToRender.map(getProductId).filter(Boolean).join("|");
    }, [productsToRender]);

    const selectedProduct = useMemo(() => {
        if (!selectedSlot?.productId) return null;

        return productsToRender.find((product) => getProductId(product) === selectedSlot.productId) || null;
    }, [productsToRender, selectedSlot]);

    const selectedProductSlots = useMemo(() => {
        if (!selectedSlot?.productId) return [];

        return (slotsByProductId[selectedSlot.productId] || [])
            .sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
    }, [selectedSlot, slotsByProductId]);

    const selectedSala = selectedProduct?.localSala || selectedSlot?.localSala || null;
    const selectedCapacity = getCapacityRange(selectedSala?.cantidad);
    const selectedRoomName = selectedSala?.nombre || selectedSlot?.productName || selectedProduct?.name || detail.room;
    const selectedSiteLabel = roomCard.sites?.[selectedSala?.sede] || roomCard.site;
    const selectedChoiceOptions = useMemo(() => {
        const options = selectedSala?.choiseOptions || selectedSala?.choiceOptions || selectedProduct?.choiseOptions || selectedProduct?.choiceOptions || [];

        return Array.isArray(options) ? options.filter((option) => option?.enabled !== false && option?.shownToCustomers !== false && option?.showToCustomers !== false) : [];
    }, [selectedProduct, selectedSala]);

    useEffect(() => {
        setDescuentoAplicado(null);
        setDiscountMessage("");
    }, [cantidadJugadores, selectedSlot?.eventId, selectedSlot?.productId, selectedSlot?.startTime]);

    useEffect(() => {
        setBookingChoiceAnswers({});
        setOpenChoiceOption(null);
    }, [selectedProduct?.productId, selectedSala?.key]);

    useEffect(() => {
        if (!openChoiceOption) return;

        const handleOutsideClick = (event) => {
            if (choiceOptionsRef.current?.contains(event.target)) return;
            setOpenChoiceOption(null);
        };

        document.addEventListener("mousedown", handleOutsideClick);

        return () => {
            document.removeEventListener("mousedown", handleOutsideClick);
        };
    }, [openChoiceOption]);

    const selectedSlotRealDate = selectedSlot?.startTime ? new Date(selectedSlot.startTime) : fechaSeleccionada;
    const selectedTimeLabel = formatSlotTimeLabel(selectedSlot?.startTime);
    const selectedDateLabel = formatSlotDate(selectedSlotRealDate, locale);
    const fallbackUnitPriceAmount = getPriceAmount(selectedSlot, parsePriceAmount(detail.price.unit));
    const unitPriceAmount = getPriceForPlayers(precios, cantidadJugadores, fallbackUnitPriceAmount);
    const baseTotalPriceAmount = unitPriceAmount * cantidadJugadores;
    const discountAmount = getDiscountAmount(baseTotalPriceAmount, descuentoAplicado, cantidadJugadores);
    const totalPriceAmount = Math.max(baseTotalPriceAmount - discountAmount, 0);
    const unitPriceLabel = formatPrice(unitPriceAmount);
    const totalPriceLabel = `Total ${formatPrice(totalPriceAmount)}`;
    const reservationNumber = getReservationNumber(createdBooking, selectedSlot, confirmation.reservationNumber.bold);
    const confirmationEmailMessage = confirmation.emailSent.replace(/x+@gmail\.com/i, email || detail.placeholders.email);
    const printReservation = async () => {
        if (typeof window === "undefined") return;

        const logoUrl = `${window.location.origin}/logo-email.png`;
        const discountCode = discountAmount > 0
            ? (descuentoAplicado?.codigo || descuentoAplicado?.code || descuentoAplicado?.id || codigoDescuento)
            : "";

        await downloadReservationPdf({
            basePrice: formatPrice(baseTotalPriceAmount),
            discountCode,
            finalPrice: formatPrice(totalPriceAmount),
            locale,
            logoUrl,
            reservationNumber,
            roomName: selectedRoomName,
            siteLabel: selectedSiteLabel,
            slotDate: formatPdfDate(selectedSlotRealDate, locale),
            slotTime: isTrasnocheSlot(selectedSlot?.startTime)
                ? `TRASNOCHE ${formatPdfTime(selectedSlot?.startTime, locale)}`
                : formatPdfTime(selectedSlot?.startTime || fechaSeleccionada, locale),
        });
    };

    useEffect(() => {
        const controller = new AbortController();

        const getProductsAndPeopleCategories = async () => {
            try {
                setIsLoadingProducts(true);
                setBookeoError("");

                const [productsResponse, peopleCategoriesResponse] = await Promise.all([
                    fetch("/api/bookeo?action=products&itemsPerPage=100", {
                        signal: controller.signal,
                        cache: "no-store",
                    }),
                    fetch("/api/bookeo?action=peopleCategories", {
                        signal: controller.signal,
                        cache: "no-store",
                    }),
                ]);

                const productsData = await productsResponse.json();
                const peopleCategoriesData = await peopleCategoriesResponse.json();

                if (!productsResponse.ok) {
                    throw new Error(getBookeoErrorMessage(productsData));
                }

                if (!peopleCategoriesResponse.ok) {
                    throw new Error(getBookeoErrorMessage(peopleCategoriesData));
                }

                setBookeoProducts(getArrayPayload(productsData));
                setPeopleCategories(getPeopleCategoriesPayload(peopleCategoriesData));
            } catch (error) {
                if (error.name !== "AbortError") {
                    setBookeoError(error.message);
                }
            } finally {
                setIsLoadingProducts(false);
            }
        };

        getProductsAndPeopleCategories();

        return () => controller.abort();
    }, []);

    useEffect(() => {
        let isMounted = true;

        const getPrecios = async () => {
            try {
                setIsLoadingPrices(true);
                setBookeoError("");

                const docs = await getDocuments("precios");

                if (isMounted) {
                    setPrecios(docs);
                }
            } catch (error) {
                if (isMounted) {
                    console.warn("No se pudieron cargar los precios.", error);
                }
            } finally {
                if (isMounted) {
                    setIsLoadingPrices(false);
                }
            }
        };

        getPrecios();

        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        const controller = new AbortController();

        const getSlots = async () => {
            if (estaFueraDelRangoReserva(fechaSeleccionada)) {
                setBookeoSlots([]);
                setIsLoadingSlots(false);
                mostrarErrorFechaReserva();
                return;
            }

            const productIds = productIdsToFetchKey ? productIdsToFetchKey.split("|") : [];

            if (productIds.length === 0) {
                setBookeoSlots([]);
                setIsLoadingSlots(false);
                return;
            }

            const { startTime, endTime } = getDayRange(fechaSeleccionada);

            try {
                setIsLoadingSlots(true);
                setBookeoError("");

                const params = new URLSearchParams({
                    action: "slots",
                    startTime,
                    endTime,
                    itemsPerPage: "100",
                });
                const bookingsParams = new URLSearchParams({
                    action: "bookings",
                    startTime,
                    endTime,
                    includeCanceled: "false",
                    itemsPerPage: "100",
                });
                const [slotsResult, bookingsResult] = await Promise.allSettled([
                    fetch(`/api/bookeo?${params.toString()}`, {
                        signal: controller.signal,
                        cache: "no-store",
                    }),
                    fetch(`/api/bookeo?${bookingsParams.toString()}`, {
                        signal: controller.signal,
                        cache: "no-store",
                    }),
                ]);

                if (slotsResult.status === "rejected") {
                    throw slotsResult.reason;
                }

                const response = slotsResult.value;
                const data = await response.json();

                let bookedSlots = [];

                if (bookingsResult.status === "fulfilled" && bookingsResult.value.ok) {
                    const bookingsData = await bookingsResult.value.json();
                    bookedSlots = getBookedSlotsFromBookings(getArrayPayload(bookingsData), productIds);
                }

                if (!response.ok) {
                    const slotsError = new Error(getBookeoErrorMessage(data));
                    slotsError.status = data?.status || response.status;
                    throw slotsError;
                }

                const availableSlots = getArrayPayload(data).filter((slot) => productIds.includes(slot?.productId));
                const mergedSlots = mergeSlotsWithBookedSlots(availableSlots, bookedSlots);

                lastSuccessfulSlotsRef.current = mergedSlots;
                setBookeoSlots(mergedSlots);
            } catch (error) {
                if (error.name !== "AbortError") {
                    if (isBookeoRateLimitError(error) && lastSuccessfulSlotsRef.current.length > 0) {
                        setBookeoSlots(lastSuccessfulSlotsRef.current);
                        return;
                    }

                    setBookeoError(error.message);
                }
            } finally {
                setIsLoadingSlots(false);
            }
        };

        getSlots();

        return () => controller.abort();
    }, [estaFueraDelRangoReserva, fechaSeleccionada, mostrarErrorFechaReserva, productIdsToFetchKey]);

    useEffect(() => {
        if (step !== 1) return;
        setSelectedSlot(null);
    }, [fechaSeleccionada, sedeSeleccionada, step]);

    const selectSlot = useCallback((product, slot) => {
        const localSala = product.localSala || getSalaForProduct(product);
        const { min } = getCapacityRange(localSala?.cantidad);

        setSelectedSlot({
            ...slot,
            productId: slot.productId || getProductId(product),
            productName: localSala?.nombre || product.name,
            productImage: localSala?.imagen,
            productLink: product.localSala?.link,
            localSala,
        });
        setCantidadJugadores((prevCantidad) => Math.min(Math.max(prevCantidad, min), getCapacityRange(localSala?.cantidad).max));
    }, [getSalaForProduct]);

    useEffect(() => {
        if (step !== 2 || isLoadingSlots || !selectedSlot?.productId || !selectedProduct) return;

        const hasSelectedSlotForCurrentDate = selectedProductSlots.some(
            (slot) => getSlotKey(slot) === getSlotKey(selectedSlot)
        );

        const firstAvailableSlot = selectedProductSlots.find(
            (slot) => slot.numSeatsAvailable === undefined || slot.numSeatsAvailable > 0
        );

        if (!hasSelectedSlotForCurrentDate && firstAvailableSlot) {
            selectSlot(selectedProduct, firstAvailableSlot);
        }
    }, [isLoadingSlots, selectSlot, selectedProduct, selectedProductSlots, selectedSlot, step]);

    const goToBookingDetail = () => {
        if (!selectedSlot) return;
        setStep(2);
    };

    const applyDiscountCode = async () => {
        const normalizedCode = codigoDescuento.trim().toUpperCase();

        if (!normalizedCode) {
            setDescuentoAplicado(null);
            setDiscountMessage(discountMessages.empty);
            return;
        }

        if (!selectedSlot || !selectedProduct) {
            setDescuentoAplicado(null);
            setDiscountMessage("Selecciona una sala y un horario antes de validar el codigo.");
            return;
        }

        const peopleCategoryId = getPeopleCategoryId(selectedProduct, peopleCategories);

        if (!peopleCategoryId) {
            setDescuentoAplicado(null);
            setDiscountMessage("No se encontro la categoria de participantes de Bookeo para validar el codigo.");
            return;
        }

        try {
            setIsApplyingDiscount(true);
            setDiscountMessage("");

            const holdPayload = {
                action: "hold",
                eventId: selectedSlot.eventId,
                startTime: selectedSlot.startTime,
                participants: {
                    numbers: [
                        {
                            peopleCategoryId,
                            number: cantidadJugadores,
                        },
                    ],
                },
                productId: selectedSlot.productId,
                promotionCodeInput: normalizedCode,
            };

            if (holdPayload.eventId) {
                delete holdPayload.startTime;
            } else {
                delete holdPayload.eventId;
            }

            const response = await fetch("/api/bookeo?action=hold&holdDurationSeconds=60", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(holdPayload),
            });
            const data = await response.json();
            const holdId = getHoldId(data);

            if (holdId) {
                fetch(`/api/bookeo?holdId=${encodeURIComponent(holdId)}`, {
                    method: "DELETE",
                }).catch(() => {});
            }

            if (!response.ok) {
                throw new Error(getBookeoErrorMessage(data));
            }

            const discountValue = getMoneyAmount(data?.appliedPromotionDiscount);
            const discountConfig = data?.promotionApplicable && discountValue > 0
                ? {
                    codigo: normalizedCode,
                    code: normalizedCode,
                    discountType: "amount",
                    discountValue,
                    promotionName: data.promotionName,
                }
                : null;

            if (!discountConfig) {
                setDescuentoAplicado(null);
                setDiscountMessage(discountMessages.invalid);
                return;
            }

            setCodigoDescuento(normalizedCode);
            setDescuentoAplicado(discountConfig);
            setDiscountMessage(discountMessages.applied);
        } catch (error) {
            setDescuentoAplicado(null);
            setDiscountMessage(isPermissionDeniedError(error) ? discountMessages.error : error.message || discountMessages.error);
        } finally {
            setIsApplyingDiscount(false);
        }
    };

    const confirmBooking = async () => {
        const nombreInvalido = !NAME_REGEX.test(nombreApellido.trim());
        const apellidoInvalido = isMobile && !NAME_REGEX.test(apellido.trim());
        const emailInvalido = !EMAIL_REGEX.test(email.trim());
        const telefonoInvalido = !PHONE_REGEX.test(telefono.trim());
        const terminosInvalido = !aceptaTerminos;

        if (nombreInvalido || apellidoInvalido || emailInvalido || telefonoInvalido || terminosInvalido) {
            setDataError({
                nombreApellido: nombreInvalido,
                apellido: apellidoInvalido,
                email: emailInvalido,
                telefono: telefonoInvalido,
                aceptaTerminos: terminosInvalido,
            });
            return;
        }

        setDataError({
            nombreApellido: false,
            apellido: false,
            email: false,
            telefono: false,
            aceptaTerminos: false,
        });

        if (!selectedSlot || !selectedProduct) {
            setBookeoError("Selecciona una sala y un horario disponible antes de reservar.");
            return;
        }

        if (estaFueraDelRangoReserva(selectedSlotRealDate)) {
            mostrarErrorFechaReserva();
            return;
        }

        if (selectedSlot.numSeatsAvailable !== undefined && selectedSlot.numSeatsAvailable < cantidadJugadores) {
            setBookeoError("Ese horario ya no tiene cupos suficientes. Elegi otro horario disponible.");
            return;
        }

        const nameParts = nombreApellido.trim().split(/\s+/);
        const firstName = isMobile ? nombreApellido.trim() : nameParts[0];
        const lastName = isMobile ? apellido.trim() : nameParts.slice(1).join(" ") || nameParts[0];
        const peopleCategoryId = getPeopleCategoryId(selectedProduct, peopleCategories);

        if (!peopleCategoryId) {
            setBookeoError("No se encontro la categoria de participantes de Bookeo para esta sala.");
            return;
        }

        const bookingOptions = selectedChoiceOptions.map((option, index) => {
            const optionKey = getChoiceOptionKey(option, index);
            const answer = bookingChoiceAnswers[optionKey];

            if (!option?.id || !answer?.label) return null;

            return {
                id: option.id,
                value: answer.label,
            };
        });

        if (selectedChoiceOptions.length > 0 && bookingOptions.some((option) => !option)) {
            setBookeoError("Responde todas las preguntas antes de reservar.");
            return;
        }

        const bookingPayload = {
            action: "booking",
            eventId: selectedSlot.eventId,
            startTime: selectedSlot.startTime,
            customer: {
                firstName,
                lastName,
                emailAddress: email.trim(),
                phoneNumbers: [
                    {
                        number: telefono.trim(),
                        type: "mobile",
                    },
                ],
            },
            participants: {
                numbers: [
                    {
                        peopleCategoryId,
                        number: cantidadJugadores,
                    },
                ],
            },
            productId: selectedSlot.productId,
        };

        if (bookingOptions.length > 0) {
            bookingPayload.options = bookingOptions;
        }

        const appliedDiscountCode = discountAmount > 0
            ? (descuentoAplicado?.codigo || descuentoAplicado?.code || codigoDescuento)
            : "";

        if (appliedDiscountCode) {
            bookingPayload.promotionCodeInput = appliedDiscountCode;
        }

        if (bookingPayload.eventId) {
            delete bookingPayload.startTime;
        } else {
            delete bookingPayload.eventId;
        }

        try {
            setIsCreatingBooking(true);
            setBookeoError("");
            setCreatedBooking(null);

            const response = await fetch("/api/bookeo?notifyUsers=true&notifyCustomer=true", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(bookingPayload),
            });
            const data = await response.json();

            if (!response.ok) {
                throw new Error(getBookeoErrorMessage(data));
            }

            setCreatedBooking(data);
            setStep(3);
        } catch (error) {
            setBookeoError(error.message || "No se pudo crear la reserva en Bookeo.");
        } finally {
            setIsCreatingBooking(false);
        }
    };

    const changeCarouselImage = (productId, direction, totalImages) => {
        setCarouselIndexes((prevIndexes) => {
            const currentIndex = prevIndexes[productId] || 0;
            const nextIndex = (currentIndex + direction + totalImages) % totalImages;

            return {
                ...prevIndexes,
                [productId]: nextIndex,
            };
        });
    };

    const getSedeButtonStyle = (sede) => {
        const isSelected = sedeSeleccionada === sede;

        return {
            color: isSelected ? "#000" : "#9d99a3",
            backgroundColor: isSelected ? (sede === "recoleta" ? "#C6EF4C" : "#FF9869") : "transparent",
        };
    };

    const getSedeIconStyle = (sede) => ({
        fill: sedeSeleccionada === sede ? "#000" : "#9d99a3",
    });

    const getChoiceOptionKey = (option, index) => option?.id || option?.name || `choice-option-${index}`;
    const getChoiceValueLabel = (value) => value?.value || value?.name || value?.label || String(value || "");
    const getChoiceValueId = (value) => value?.id || value?.valueId || value?.optionValueId || getChoiceValueLabel(value);
    const getChoiceValues = (option) => Array.isArray(option?.values) ? option.values : [];

    const handleChoiceAnswerChange = (optionKey, option, value) => {
        const label = getChoiceValueLabel(value);

        setBookingChoiceAnswers((prevAnswers) => ({
            ...prevAnswers,
            [optionKey]: {
                optionId: option?.id || optionKey,
                optionName: option?.name || "",
                valueId: getChoiceValueId(value),
                label,
            },
        }));
        setOpenChoiceOption(null);
    };

    const selectSede = (sede) => {
        if (sedeSeleccionada === sede) return;

        setSedeSeleccionada(sede);
        window.requestAnimationFrame(() => {
            const cardsContainer = cardsContainerRef.current;
            if (!cardsContainer) return;

            const navHeight = document.getElementById("turneraStep1SelectNav")?.offsetHeight || 0;
            const scrollTop = cardsContainer.getBoundingClientRect().top + window.scrollY - navHeight - 24;

            window.scrollTo({
                top: scrollTop,
                behavior: "smooth",
            });
        });
    };


    return (
        <main id="turneraComponent">
            <section id="turneraHeader">
                <h1>{header.title.split('\n')[0]} <br /> {header.title.split('\n')[1]}</h1>
                <p>{header.subtitle}</p>
                <Textura select={'gotas-rosas-aqua'} />
            </section>
            {step === 1 && <div id="turneraStep1">
                <section id="turneraStep1SelectContainer">
                    <div id="turneraStep1SelectNav">
                        {
                            !isMobileNavStep1 ? 
                        <p>
                            <span onClick={() => selectSede('recoleta')} style={getSedeButtonStyle('recoleta')}>
                                Recoleta
                                <svg width="27" height="32" viewBox="0 0 27 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M22.7603 3.84125C17.5536 -1.28042 9.11194 -1.28042 3.90528 3.84125C2.66908 5.04897 1.68679 6.49163 1.01613 8.08443C0.34548 9.67723 0 11.388 0 13.1163C0 14.8445 0.34548 16.5553 1.01613 18.1481C1.68679 19.7409 2.66908 21.1835 3.90528 22.3912L13.3319 31.6663L22.7603 22.3912C23.9965 21.1835 24.9788 19.7409 25.6494 18.1481C26.3201 16.5553 26.6655 14.8445 26.6655 13.1163C26.6655 11.388 26.3201 9.67723 25.6494 8.08443C24.9788 6.49163 23.9965 5.04897 22.7603 3.84125ZM13.3319 17.4996C12.2186 17.4996 11.1736 17.0662 10.3853 16.2796C9.60486 15.4975 9.16657 14.4378 9.16657 13.3329C9.16657 12.2281 9.60486 11.1683 10.3853 10.3862C11.1719 9.59958 12.2186 9.16625 13.3319 9.16625C14.4453 9.16625 15.4919 9.59958 16.2786 10.3862C17.059 11.1683 17.4973 12.2281 17.4973 13.3329C17.4973 14.4378 17.059 15.4975 16.2786 16.2796C15.4919 17.0662 14.4453 17.4996 13.3319 17.4996Z" style={getSedeIconStyle('recoleta')} />
                                </svg>
                            </span>
                            <span onClick={() => selectSede('palermo')} style={getSedeButtonStyle('palermo')}>
                                Palermo
                                <svg width="27" height="32" viewBox="0 0 27 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M22.7603 3.84125C17.5536 -1.28042 9.11194 -1.28042 3.90528 3.84125C2.66908 5.04897 1.68679 6.49163 1.01613 8.08443C0.34548 9.67723 0 11.388 0 13.1163C0 14.8445 0.34548 16.5553 1.01613 18.1481C1.68679 19.7409 2.66908 21.1835 3.90528 22.3912L13.3319 31.6663L22.7603 22.3912C23.9965 21.1835 24.9788 19.7409 25.6494 18.1481C26.3201 16.5553 26.6655 14.8445 26.6655 13.1163C26.6655 11.388 26.3201 9.67723 25.6494 8.08443C24.9788 6.49163 23.9965 5.04897 22.7603 3.84125ZM13.3319 17.4996C12.2186 17.4996 11.1736 17.0662 10.3853 16.2796C9.60486 15.4975 9.16657 14.4378 9.16657 13.3329C9.16657 12.2281 9.60486 11.1683 10.3853 10.3862C11.1719 9.59958 12.2186 9.16625 13.3319 9.16625C14.4453 9.16625 15.4919 9.59958 16.2786 10.3862C17.059 11.1683 17.4973 12.2281 17.4973 13.3329C17.4973 14.4378 17.059 15.4975 16.2786 16.2796C15.4919 17.0662 14.4453 17.4996 13.3319 17.4996Z" style={getSedeIconStyle('palermo')} />
                                </svg>
                            </span>
                        </p> : 
                        <article>
                            <p>
                                <span onClick={() => selectSede('recoleta')} style={getSedeButtonStyle('recoleta')}>
                                    Recoleta
                                    <svg width="27" height="32" viewBox="0 0 27 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M22.7603 3.84125C17.5536 -1.28042 9.11194 -1.28042 3.90528 3.84125C2.66908 5.04897 1.68679 6.49163 1.01613 8.08443C0.34548 9.67723 0 11.388 0 13.1163C0 14.8445 0.34548 16.5553 1.01613 18.1481C1.68679 19.7409 2.66908 21.1835 3.90528 22.3912L13.3319 31.6663L22.7603 22.3912C23.9965 21.1835 24.9788 19.7409 25.6494 18.1481C26.3201 16.5553 26.6655 14.8445 26.6655 13.1163C26.6655 11.388 26.3201 9.67723 25.6494 8.08443C24.9788 6.49163 23.9965 5.04897 22.7603 3.84125ZM13.3319 17.4996C12.2186 17.4996 11.1736 17.0662 10.3853 16.2796C9.60486 15.4975 9.16657 14.4378 9.16657 13.3329C9.16657 12.2281 9.60486 11.1683 10.3853 10.3862C11.1719 9.59958 12.2186 9.16625 13.3319 9.16625C14.4453 9.16625 15.4919 9.59958 16.2786 10.3862C17.059 11.1683 17.4973 12.2281 17.4973 13.3329C17.4973 14.4378 17.059 15.4975 16.2786 16.2796C15.4919 17.0662 14.4453 17.4996 13.3319 17.4996Z" style={getSedeIconStyle('recoleta')} />
                                    </svg>
                                </span>
                                <span onClick={() => selectSede('palermo')} style={getSedeButtonStyle('palermo')}>
                                    Palermo
                                    <svg width="27" height="32" viewBox="0 0 27 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M22.7603 3.84125C17.5536 -1.28042 9.11194 -1.28042 3.90528 3.84125C2.66908 5.04897 1.68679 6.49163 1.01613 8.08443C0.34548 9.67723 0 11.388 0 13.1163C0 14.8445 0.34548 16.5553 1.01613 18.1481C1.68679 19.7409 2.66908 21.1835 3.90528 22.3912L13.3319 31.6663L22.7603 22.3912C23.9965 21.1835 24.9788 19.7409 25.6494 18.1481C26.3201 16.5553 26.6655 14.8445 26.6655 13.1163C26.6655 11.388 26.3201 9.67723 25.6494 8.08443C24.9788 6.49163 23.9965 5.04897 22.7603 3.84125ZM13.3319 17.4996C12.2186 17.4996 11.1736 17.0662 10.3853 16.2796C9.60486 15.4975 9.16657 14.4378 9.16657 13.3329C9.16657 12.2281 9.60486 11.1683 10.3853 10.3862C11.1719 9.59958 12.2186 9.16625 13.3319 9.16625C14.4453 9.16625 15.4919 9.59958 16.2786 10.3862C17.059 11.1683 17.4973 12.2281 17.4973 13.3329C17.4973 14.4378 17.059 15.4975 16.2786 16.2796C15.4919 17.0662 14.4453 17.4996 13.3319 17.4996Z" style={getSedeIconStyle('palermo')} />
                                    </svg>
                                </span>
                            </p>
                        </article>
                        }
                        <div>
                            <button onClick={diaAnterior} disabled={estaEnFechaActual} aria-disabled={estaEnFechaActual}><svg width="8" height="15" viewBox="0 0 8 15" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M8 13.3559L6.8102 14.5445L0.329634 8.06622C0.225171 7.96242 0.142267 7.83898 0.0856951 7.70301C0.0291229 7.56704 -1.29757e-06 7.42122 -1.27182e-06 7.27395C-1.24607e-06 7.12668 0.029123 6.98087 0.0856953 6.8449C0.142268 6.70893 0.225171 6.58549 0.329634 6.48168L6.8102 1.19073e-06L7.99888 1.18868L1.91641 7.27227L8 13.3559Z" fill="#0A001A" />
                            </svg>
                                {header.previousDay}</button>
                            <h2>{formatearFechaSeleccionada(fechaSeleccionada)}<svg onClick={() => setShowCalendar(!showCalendar)} width="58" height="58" viewBox="0 0 58 58" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <rect width="58" height="58" rx="29" fill="null" />
                                <path d="M35.6667 31.6667C36.0203 31.6667 36.3594 31.5262 36.6095 31.2761C36.8595 31.0261 37 30.687 37 30.3333C37 29.9797 36.8595 29.6406 36.6095 29.3905C36.3594 29.1405 36.0203 29 35.6667 29C35.313 29 34.9739 29.1405 34.7239 29.3905C34.4738 29.6406 34.3333 29.9797 34.3333 30.3333C34.3333 30.687 34.4738 31.0261 34.7239 31.2761C34.9739 31.5262 35.313 31.6667 35.6667 31.6667ZM35.6667 37C36.0203 37 36.3594 36.8595 36.6095 36.6095C36.8595 36.3594 37 36.0203 37 35.6667C37 35.313 36.8595 34.9739 36.6095 34.7239C36.3594 34.4738 36.0203 34.3333 35.6667 34.3333C35.313 34.3333 34.9739 34.4738 34.7239 34.7239C34.4738 34.9739 34.3333 35.313 34.3333 35.6667C34.3333 36.0203 34.4738 36.3594 34.7239 36.6095C34.9739 36.8595 35.313 37 35.6667 37ZM30.3333 30.3333C30.3333 30.687 30.1929 31.0261 29.9428 31.2761C29.6928 31.5262 29.3536 31.6667 29 31.6667C28.6464 31.6667 28.3072 31.5262 28.0572 31.2761C27.8071 31.0261 27.6667 30.687 27.6667 30.3333C27.6667 29.9797 27.8071 29.6406 28.0572 29.3905C28.3072 29.1405 28.6464 29 29 29C29.3536 29 29.6928 29.1405 29.9428 29.3905C30.1929 29.6406 30.3333 29.9797 30.3333 30.3333ZM30.3333 35.6667C30.3333 36.0203 30.1929 36.3594 29.9428 36.6095C29.6928 36.8595 29.3536 37 29 37C28.6464 37 28.3072 36.8595 28.0572 36.6095C27.8071 36.3594 27.6667 36.0203 27.6667 35.6667C27.6667 35.313 27.8071 34.9739 28.0572 34.7239C28.3072 34.4738 28.6464 34.3333 29 34.3333C29.3536 34.3333 29.6928 34.4738 29.9428 34.7239C30.1929 34.9739 30.3333 35.313 30.3333 35.6667ZM22.3333 31.6667C22.687 31.6667 23.0261 31.5262 23.2761 31.2761C23.5262 31.0261 23.6667 30.687 23.6667 30.3333C23.6667 29.9797 23.5262 29.6406 23.2761 29.3905C23.0261 29.1405 22.687 29 22.3333 29C21.9797 29 21.6406 29.1405 21.3905 29.3905C21.1405 29.6406 21 29.9797 21 30.3333C21 30.687 21.1405 31.0261 21.3905 31.2761C21.6406 31.5262 21.9797 31.6667 22.3333 31.6667ZM22.3333 37C22.687 37 23.0261 36.8595 23.2761 36.6095C23.5262 36.3594 23.6667 36.0203 23.6667 35.6667C23.6667 35.313 23.5262 34.9739 23.2761 34.7239C23.0261 34.4738 22.687 34.3333 22.3333 34.3333C21.9797 34.3333 21.6406 34.4738 21.3905 34.7239C21.1405 34.9739 21 35.313 21 35.6667C21 36.0203 21.1405 36.3594 21.3905 36.6095C21.6406 36.8595 21.9797 37 22.3333 37Z" fill="#0A001A" />
                                <path fillRule="evenodd" clipRule="evenodd" d="M22.3333 15.3334C22.5985 15.3334 22.8529 15.4387 23.0404 15.6263C23.2279 15.8138 23.3333 16.0682 23.3333 16.3334V17.3507C24.216 17.3334 25.188 17.3334 26.2573 17.3334H31.7413C32.812 17.3334 33.784 17.3334 34.6666 17.3507V16.3334C34.6666 16.0682 34.772 15.8138 34.9595 15.6263C35.1471 15.4387 35.4014 15.3334 35.6666 15.3334C35.9319 15.3334 36.1862 15.4387 36.3737 15.6263C36.5613 15.8138 36.6666 16.0682 36.6666 16.3334V17.436C37.0133 17.4627 37.3417 17.4965 37.652 17.5374C39.2146 17.748 40.48 18.1907 41.4786 19.188C42.476 20.1867 42.9186 21.452 43.1293 23.0147C43.3333 24.5347 43.3333 26.4747 43.3333 28.9254V31.7414C43.3333 34.192 43.3333 36.1334 43.1293 37.652C42.9186 39.2147 42.476 40.48 41.4786 41.4787C40.48 42.476 39.2146 42.9187 37.652 43.1294C36.132 43.3334 34.192 43.3334 31.7413 43.3334H26.26C23.8093 43.3334 21.868 43.3334 20.3493 43.1294C18.7866 42.9187 17.5213 42.476 16.5226 41.4787C15.5253 40.48 15.0826 39.2147 14.872 37.652C14.668 36.132 14.668 34.192 14.668 31.7414V28.9254C14.668 26.4747 14.668 24.5334 14.872 23.0147C15.0826 21.452 15.5253 20.1867 16.5226 19.188C17.5213 18.1907 18.7866 17.748 20.3493 17.5374C20.6604 17.4965 20.9889 17.4627 21.3346 17.436V16.3334C21.3346 16.0684 21.4398 15.8142 21.6271 15.6267C21.8143 15.4392 22.0683 15.3337 22.3333 15.3334ZM20.6133 19.52C19.2733 19.7 18.5 20.0387 17.936 20.6027C17.372 21.1667 17.0333 21.94 16.8533 23.28C16.8231 23.5067 16.7973 23.7463 16.776 23.9987H41.224C41.2026 23.7463 41.1769 23.5063 41.1466 23.2787C40.9666 21.9387 40.628 21.1654 40.064 20.6014C39.5 20.0374 38.7266 19.6987 37.3853 19.5187C36.016 19.3347 34.2093 19.332 31.6666 19.332H26.3333C23.7906 19.332 21.9853 19.336 20.6133 19.52ZM16.6666 29C16.6666 27.8614 16.6666 26.8707 16.684 26H41.316C41.3333 26.8707 41.3333 27.8614 41.3333 29V31.6667C41.3333 34.2094 41.3306 36.016 41.1466 37.3867C40.9666 38.7267 40.628 39.5 40.064 40.064C39.5 40.628 38.7266 40.9667 37.3853 41.1467C36.016 41.3307 34.2093 41.3334 31.6666 41.3334H26.3333C23.7906 41.3334 21.9853 41.3307 20.6133 41.1467C19.2733 40.9667 18.5 40.628 17.936 40.064C17.372 39.5 17.0333 38.7267 16.8533 37.3854C16.6693 36.016 16.6666 34.2094 16.6666 31.6667V29Z" fill="#0A001A" />
                            </svg>
                            </h2>
                            {showCalendar && <CalendarComponent fechaDeEntrega={fechaSeleccionada} setFechaDeEntrega={setFechaSeleccionada} setShowCalendar={setShowCalendar} onInvalidDate={validarFechaReserva} />}
                            <button onClick={diaSiguiente}>{header.nextDay} <svg width="8" height="15" viewBox="0 0 8 15" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M7.39743e-07 1.18871L1.1898 2.34835e-05L7.67036 6.47834C7.77483 6.58214 7.85773 6.70558 7.9143 6.84155C7.97088 6.97752 8 7.12334 8 7.27061C8 7.41788 7.97088 7.56369 7.9143 7.69966C7.85773 7.83563 7.77483 7.95907 7.67036 8.06287L1.18981 14.5446L0.00112285 13.3559L6.08359 7.27229L7.39743e-07 1.18871Z" fill="#0A001A" />
                            </svg>
                            </button>
                        </div>
                    </div>
                    {bookingDateError && <p className="turneraBookeoStatus">{bookingDateError}</p>}
                    {bookeoError && <p className="turneraBookeoStatus">{bookeoError}</p>}
                    {(isLoadingProducts || isLoadingSlots) && <p className="turneraBookeoStatus">Cargando disponibilidad...</p>}
                    {!isLoadingProducts && !bookingDateError && !bookeoError && productsToRender.length === 0 && (
                        <p className="turneraBookeoStatus">No hay salas disponibles para esta sede.</p>
                    )}
                    <div id="cardsContainer" ref={cardsContainerRef}>
                        {productsToRender.map((product) => {
                            const productId = getProductId(product);
                            const slots = (slotsByProductId[productId] || [])
                                .sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
                            const productImages = getSalaCarouselImages(product.localSala?.imagen);
                            const productImage = productImages[carouselIndexes[productId] || 0];
                            const productLink = product.localSala?.link || "/";
                            const productDisplayName = product.localSala?.nombre || product.name;
                            const productSiteLabel = roomCard.sites?.[product.localSala?.sede] || roomCard.site;

                            return (
                                <article className="cardReservar" key={productId}>
                                    <div className="cardReservarFotosContainer">
                                        <Image src={productImage} alt={productDisplayName || "foto sala"} width={400} height={400} />
                                        <button
                                            type="button"
                                            aria-label="Imagen anterior"
                                            onClick={() => changeCarouselImage(productId, -1, productImages.length)}
                                        >
                                            <svg width="9" height="16" viewBox="0 0 9 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                                                <path d="M9 14.6924L7.66147 16L0.37084 8.8734C0.253319 8.75921 0.160052 8.62342 0.0964085 8.47384C0.0327647 8.32426 0 8.16386 0 8.00185C0 7.83984 0.0327647 7.67944 0.0964085 7.52986C0.160052 7.38029 0.253319 7.24449 0.37084 7.1303L7.66147 0L8.99874 1.30763L2.15597 8L9 14.6924Z" fill="white" />
                                            </svg>
                                        </button>
                                        <button
                                            type="button"
                                            aria-label="Imagen siguiente"
                                            onClick={() => changeCarouselImage(productId, 1, productImages.length)}
                                        >
                                            <svg width="9" height="16" viewBox="0 0 9 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                                                <path d="M1.28445e-06 1.30763L1.33853 -6.69787e-07L8.62916 7.1266C8.74668 7.24079 8.83995 7.37658 8.90359 7.52616C8.96724 7.67574 9 7.83614 9 7.99815C9 8.16016 8.96724 8.32056 8.90359 8.47014C8.83995 8.61971 8.74668 8.75551 8.62916 8.8697L1.33853 16L0.00126087 14.6924L6.84403 8L1.28445e-06 1.30763Z" fill="white" />
                                            </svg>
                                        </button>
                                        <p>{productSiteLabel} <svg width="22" height="26" viewBox="0 0 22 26" fill="none" xmlns="http://www.w3.org/2000/svg">
                                            <path d="M18.2082 3.073C14.0429 -1.02433 7.28955 -1.02433 3.12422 3.073C2.13526 4.03918 1.34943 5.19331 0.812907 6.46755C0.276384 7.74178 0 9.11042 0 10.493C0 11.8756 0.276384 13.2442 0.812907 14.5185C1.34943 15.7927 2.13526 16.9468 3.12422 17.913L10.6656 25.333L18.2082 17.913C19.1972 16.9468 19.983 15.7927 20.5195 14.5185C21.0561 13.2442 21.3324 11.8756 21.3324 10.493C21.3324 9.11042 21.0561 7.74178 20.5195 6.46755C19.983 5.19331 19.1972 4.03918 18.2082 3.073ZM10.6656 13.9997C9.77489 13.9997 8.93889 13.653 8.30822 13.0237C7.68389 12.398 7.33325 11.5502 7.33325 10.6663C7.33325 9.78245 7.68389 8.93467 8.30822 8.309C8.93755 7.67967 9.77489 7.333 10.6656 7.333C11.5562 7.333 12.3936 7.67967 13.0229 8.309C13.6472 8.93467 13.9979 9.78245 13.9979 10.6663C13.9979 11.5502 13.6472 12.398 13.0229 13.0237C12.3936 13.653 11.5562 13.9997 10.6656 13.9997Z" fill="white" />
                                        </svg>
                                        </p>
                                    </div>
                                    <h3>{productDisplayName}</h3>
                                    <p>{roomCard.selectTime}</p>
                                    <div className="cardReservarHorariosContainer">
                                        {slots.map((slot) => {
                                            const isAvailable = slot.numSeatsAvailable === undefined || slot.numSeatsAvailable > 0;
                                            const isSelected = selectedSlot?.productId === productId && getSlotKey(selectedSlot) === getSlotKey(slot);
                                            const isTrasnoche = isTrasnocheSlot(slot.startTime);

                                            return (
                                                <button
                                                    className={`${isSelected ? "selected" : ""} ${!isAvailable ? "unavailable" : ""} ${isTrasnoche ? "trasnoche" : ""}`.trim()}
                                                    key={`${productId}-${getSlotKey(slot)}`}
                                                    type="button"
                                                    onClick={() => selectSlot(product, slot)}
                                                    disabled={!isAvailable}
                                                    aria-pressed={isSelected}
                                                >
                                                    {
                                                        isTrasnoche ? <>
                                                            <p>
                                                                <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                                                                    <path d="M17.465 12.7709C17.635 12.3659 17.1492 12.0209 16.7417 12.2009C15.927 12.5581 15.047 12.7419 14.1575 12.7409C10.67 12.7409 7.84333 9.97088 7.84333 6.55338C7.84298 5.39963 8.17072 4.26957 8.78833 3.29505C9.025 2.92172 8.74083 2.40505 8.3075 2.51505C4.96667 3.36755 2.5 6.34422 2.5 9.88505C2.5 14.0909 5.97917 17.5 10.2717 17.5C13.5217 17.5 16.305 15.5459 17.465 12.7709Z" fill="#9B3FAA" />
                                                                    <path d="M13.0092 2.58591C12.5675 2.29091 12.0408 2.81757 12.335 3.25924L12.86 4.04674C13.0732 4.36596 13.187 4.74121 13.187 5.12507C13.187 5.50893 13.0732 5.88418 12.86 6.20341L12.335 6.99091C12.0408 7.43257 12.5683 7.95924 13.01 7.66424L13.7967 7.13924C14.1159 6.92606 14.4911 6.81228 14.875 6.81228C15.2589 6.81228 15.6341 6.92606 15.9533 7.13924L16.7408 7.66424C17.1825 7.95924 17.7092 7.43257 17.4142 6.99091L16.8892 6.20341C16.676 5.88418 16.5622 5.50893 16.5622 5.12507C16.5622 4.74121 16.676 4.36596 16.8892 4.04674L17.4142 3.25924C17.7092 2.81757 17.1825 2.29091 16.74 2.58591L15.9533 3.11091C15.6341 3.32409 15.2589 3.43787 14.875 3.43787C14.4911 3.43787 14.1159 3.32409 13.7967 3.11091L13.0092 2.58591Z" fill="#9B3FAA" />
                                                                </svg>
                                                            </p>
                                                            <p>
                                                                {formatSlotTimeLabel(slot.startTime)}
                                                                <span>{isAvailable ? roomCard.available : roomCard.unavailable}</span>
                                                            </p>
                                                        </>
                                                            : <>
                                                                <p><TbClock />{formatSlotTimeLabel(slot.startTime)}</p>
                                                                <p>{isAvailable ? roomCard.available : roomCard.unavailable}</p>
                                                            </>
                                                    }
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <div className="cardReservarContainer">
                                        <Link href={productLink}>{roomCard.moreInfo}</Link>
                                        <button
                                            onClick={goToBookingDetail}
                                            disabled={!selectedSlot || selectedSlot.productId !== productId}
                                            type="button"
                                        >
                                            {roomCard.book}
                                        </button>
                                    </div>
                                    <Textura select={product.localSala?.textura || 'espiral-rosa-verde'} />
                                </article>
                            );
                        })}
                    </div>
                    <p id="bookeo">Powered by <b>Bookeo</b></p>
                </section>
                <EmpresasSeventhSection />
                <HomeSeventhSection />
            </div>}

            {
                step === 2 && <div id="turneraStep2">
                    <article className="turneraStep2Card">
                        <div>
                            <h3>{selectedRoomName}</h3>
                            <p>{selectedSiteLabel} <svg width="22" height="26" viewBox="0 0 22 26" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M18.2082 3.073C14.0429 -1.02433 7.28955 -1.02433 3.12422 3.073C2.13526 4.03918 1.34943 5.19331 0.812907 6.46755C0.276384 7.74178 0 9.11042 0 10.493C0 11.8756 0.276384 13.2442 0.812907 14.5185C1.34943 15.7927 2.13526 16.9468 3.12422 17.913L10.6656 25.333L18.2082 17.913C19.1972 16.9468 19.983 15.7927 20.5195 14.5185C21.0561 13.2442 21.3324 11.8756 21.3324 10.493C21.3324 9.11042 21.0561 7.74178 20.5195 6.46755C19.983 5.19331 19.1972 4.03918 18.2082 3.073ZM10.6656 13.9997C9.77489 13.9997 8.93889 13.653 8.30822 13.0237C7.68389 12.398 7.33325 11.5502 7.33325 10.6663C7.33325 9.78245 7.68389 8.93467 8.30822 8.309C8.93755 7.67967 9.77489 7.333 10.6656 7.333C11.5562 7.333 12.3936 7.67967 13.0229 8.309C13.6472 8.93467 13.9979 9.78245 13.9979 10.6663C13.9979 11.5502 13.6472 12.398 13.0229 13.0237C12.3936 13.653 11.5562 13.9997 10.6656 13.9997Z" fill="#0A001A" />
                            </svg>
                            </p>
                            <div>
                                <button onClick={() => setShowHorarios(!showHorarios)}><svg width="22" height="22" viewBox="0 0 22 22" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M11.0015 0C17.0776 0 22.003 4.92537 22.003 11.0015C22.003 17.0776 17.0776 22.003 11.0015 22.003C4.92537 22.003 0 17.0776 0 11.0015C0 4.92537 4.92537 0 11.0015 0ZM11.0015 2.2003C8.66728 2.2003 6.42866 3.12757 4.77811 4.77811C3.12757 6.42866 2.2003 8.66728 2.2003 11.0015C2.2003 13.3357 3.12757 15.5743 4.77811 17.2249C6.42866 18.8754 8.66728 19.8027 11.0015 19.8027C13.3357 19.8027 15.5743 18.8754 17.2249 17.2249C18.8754 15.5743 19.8027 13.3357 19.8027 11.0015C19.8027 8.66728 18.8754 6.42866 17.2249 4.77811C15.5743 3.12757 13.3357 2.2003 11.0015 2.2003ZM11.0015 4.4006C11.271 4.40064 11.531 4.49956 11.7324 4.67862C11.9338 4.85768 12.0624 5.10442 12.0939 5.37203L12.1016 5.50075V10.546L15.0798 13.5241C15.2771 13.7221 15.3916 13.9878 15.4001 14.2672C15.4087 14.5465 15.3105 14.8187 15.1257 15.0284C14.9408 15.238 14.6831 15.3694 14.4048 15.3959C14.1266 15.4224 13.8487 15.342 13.6276 15.1711L13.5241 15.0798L10.2237 11.7793C10.0527 11.6082 9.94289 11.3855 9.91125 11.1456L9.90135 11.0015V5.50075C9.90135 5.20897 10.0173 4.92914 10.2236 4.72283C10.4299 4.51651 10.7097 4.4006 11.0015 4.4006Z" fill="black" />
                                </svg>
                                    {selectedTimeLabel}</button>
                                <button onClick={() => setShowCalendar(!showCalendar)}>
                                    {selectedDateLabel}
                                </button>
                                {showCalendar && <CalendarComponent fechaDeEntrega={fechaSeleccionada} setFechaDeEntrega={setFechaSeleccionada} setShowCalendar={setShowCalendar} onInvalidDate={validarFechaReserva} />}
                                {showHorarios && <div id="horariosContainer">
                                    {selectedProductSlots.map((slot) => {
                                        const isAvailable = slot.numSeatsAvailable === undefined || slot.numSeatsAvailable > 0;
                                        const isSelected = getSlotKey(selectedSlot) === getSlotKey(slot);
                                        const isTrasnoche = isTrasnocheSlot(slot.startTime);

                                        return (
                                            <button
                                                key={`${slot.productId}-${getSlotKey(slot)}`}
                                                type="button"
                                                className={`${isSelected ? "selected" : ""} ${!isAvailable ? "unavailable" : ""} ${isTrasnoche ? "trasnoche" : ""}`.trim()}
                                                onClick={() => {
                                                    if (!selectedProduct || !isAvailable) return;
                                                    selectSlot(selectedProduct, slot);
                                                    setShowHorarios(false);
                                                }}
                                                disabled={!isAvailable}
                                                aria-pressed={isSelected}
                                            >
                                                {
                                                        isTrasnoche ? <>
                                                            <p>
                                                                <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                                                                    <path d="M17.465 12.7709C17.635 12.3659 17.1492 12.0209 16.7417 12.2009C15.927 12.5581 15.047 12.7419 14.1575 12.7409C10.67 12.7409 7.84333 9.97088 7.84333 6.55338C7.84298 5.39963 8.17072 4.26957 8.78833 3.29505C9.025 2.92172 8.74083 2.40505 8.3075 2.51505C4.96667 3.36755 2.5 6.34422 2.5 9.88505C2.5 14.0909 5.97917 17.5 10.2717 17.5C13.5217 17.5 16.305 15.5459 17.465 12.7709Z" fill="#9B3FAA" />
                                                                    <path d="M13.0092 2.58591C12.5675 2.29091 12.0408 2.81757 12.335 3.25924L12.86 4.04674C13.0732 4.36596 13.187 4.74121 13.187 5.12507C13.187 5.50893 13.0732 5.88418 12.86 6.20341L12.335 6.99091C12.0408 7.43257 12.5683 7.95924 13.01 7.66424L13.7967 7.13924C14.1159 6.92606 14.4911 6.81228 14.875 6.81228C15.2589 6.81228 15.6341 6.92606 15.9533 7.13924L16.7408 7.66424C17.1825 7.95924 17.7092 7.43257 17.4142 6.99091L16.8892 6.20341C16.676 5.88418 16.5622 5.50893 16.5622 5.12507C16.5622 4.74121 16.676 4.36596 16.8892 4.04674L17.4142 3.25924C17.7092 2.81757 17.1825 2.29091 16.74 2.58591L15.9533 3.11091C15.6341 3.32409 15.2589 3.43787 14.875 3.43787C14.4911 3.43787 14.1159 3.32409 13.7967 3.11091L13.0092 2.58591Z" fill="#9B3FAA" />
                                                                </svg>

                                                            </p>
                                                            <p>
                                                                {formatSlotTimeLabel(slot.startTime)}
                                                                <span>{isAvailable ? roomCard.available : roomCard.unavailable}</span>
                                                            </p>
                                                        </>
                                                            : <>
                                                                <p><TbClock />{formatSlotTimeLabel(slot.startTime)}</p>
                                                                <p>{isAvailable ? roomCard.available : roomCard.unavailable}</p>
                                                            </>
                                                    }
                                            </button>
                                        );
                                    })}
                                </div>}
                            </div>
                            <div>
                                <p>{detail.players}</p>
                                <button onClick={reducirCantidadJugadores}><svg width="10" height="2" viewBox="0 0 10 2" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M0 1H10" stroke="#0A001A" strokewidthidth="2" />
                                </svg>
                                </button>
                                <button onClick={() => setShowCantidadJugadores(!showCantidadJugadores)}>{cantidadJugadores} <svg width="13" height="8" viewBox="0 0 13 8" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M11.91 -0.000161692L12.97 1.06084L7.193 6.83984C7.10043 6.93299 6.99036 7.00692 6.86911 7.05737C6.74786 7.10782 6.61783 7.13379 6.4865 7.13379C6.35517 7.13379 6.22514 7.10782 6.10389 7.05737C5.98264 7.00692 5.87257 6.93299 5.78 6.83984L-2.65457e-07 1.06084L1.06 0.00083871L6.485 5.42484L11.91 -0.000161692Z" fill="#0A001A" />
                                </svg>
                                </button>
                                <button onClick={aumentarCantidadJugadores}><svg width="10" height="10" viewBox="0 0 10 10" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M0 4.99512H10" stroke="#0A001A" strokewidthidth="2" />
                                    <path d="M5.00488 0L5.00488 10" stroke="#0A001A" strokewidthidth="2" />
                                </svg>
                                </button>
                                {showCantidadJugadores && <div>
                                    {Array.from(
                                        { length: selectedCapacity.max - selectedCapacity.min + 1 },
                                        (_, index) => selectedCapacity.min + index
                                    ).map((cantidad) => (
                                        <p key={cantidad} onClick={() => { setCantidadJugadores(cantidad); setShowCantidadJugadores(false); }}>
                                            {cantidad}
                                        </p>
                                    ))}
                                </div>}
                            </div>
                            <p>{detail.price.label} <span>{detail.price.unitLabel} <b>{isLoadingPrices ? "Cargando..." : unitPriceLabel}</b></span></p>
                            <p>
                                {discountAmount > 0 && (
                                    <span className="turneraDiscountSummary">
                                        Subtotal {formatPrice(baseTotalPriceAmount)}
                                        <b>-{formatPrice(discountAmount)}</b>
                                    </span>
                                )}
                                {totalPriceLabel}
                            </p>
                            <p>{detail.promoQuestion}</p>
                            <p>{detail.promoNotice.before} <b>{detail.promoNotice.bold}</b>{detail.promoNotice.after}</p>
                            <div>
                                <button onClick={() => setShowIngresarCodigo(!showIngresarCodigo)}>{detail.enterCode} <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M17.1585 6.84369C16.7686 6.4536 16.5403 5.93069 16.5192 5.37951C16.4982 4.82834 16.686 4.28955 17.0451 3.87088C17.0748 3.83606 17.0902 3.7913 17.0883 3.74557C17.0864 3.69985 17.0673 3.65653 17.0348 3.62431L14.9662 1.55338C14.932 1.5192 14.8856 1.5 14.8373 1.5C14.7889 1.5 14.7426 1.5192 14.7084 1.55338L11.4112 4.85056C11.2895 4.97217 11.1979 5.12047 11.1435 5.28369C11.0894 5.44727 10.9978 5.59599 10.8762 5.71804C10.7546 5.84009 10.6062 5.93211 10.4428 5.98681C10.2794 6.04123 10.131 6.13286 10.0092 6.25447L1.55338 14.7084C1.5192 14.7426 1.5 14.7889 1.5 14.8373C1.5 14.8856 1.5192 14.932 1.55338 14.9662L3.62197 17.0348C3.65419 17.0673 3.6975 17.0864 3.74323 17.0883C3.78895 17.0902 3.83371 17.0748 3.86853 17.0451C4.28711 16.6856 4.82603 16.4975 5.37739 16.5184C5.92875 16.5393 6.45187 16.7677 6.84203 17.1579C7.23218 17.548 7.46057 18.0711 7.48148 18.6225C7.50239 19.1739 7.31427 19.7128 6.95478 20.1313C6.92508 20.1662 6.90964 20.2109 6.91155 20.2567C6.91347 20.3024 6.93259 20.3457 6.9651 20.3779L9.03369 22.4465C9.06788 22.4807 9.11425 22.4999 9.1626 22.4999C9.21094 22.4999 9.25731 22.4807 9.2915 22.4465L17.7478 13.9907C17.8694 13.8689 17.961 13.7204 18.0154 13.5571C18.0696 13.3935 18.1611 13.2448 18.2827 13.1228C18.4044 13.0007 18.5528 12.9087 18.7162 12.854C18.8794 12.7997 19.0277 12.708 19.1493 12.5863L22.4465 9.28916C22.4807 9.25496 22.4999 9.2086 22.4999 9.16025C22.4999 9.11191 22.4807 9.06554 22.4465 9.03135L20.3779 6.96275C20.3457 6.93025 20.3024 6.91112 20.2567 6.90921C20.2109 6.9073 20.1662 6.92274 20.1313 6.95244C19.7133 7.31215 19.1748 7.50078 18.6236 7.48061C18.0725 7.46045 17.5492 7.23298 17.1585 6.84369Z" stroke="white" strokemiterlimiterlimit="10" />
                                    <path d="M11.7422 6.58348L10.9683 5.80957M13.8056 8.64691L13.2895 8.13129M15.869 10.7108L15.3534 10.1947M18.1908 13.0321L17.4169 12.2582" stroke="white" strokemiterlimiterlimit="10" strokelinecapnecap="round" />
                                </svg>
                                </button>
                                {showIngresarCodigo && (
                                    <div>
                                        <input
                                            placeholder={detail.codePlaceholder}
                                            type="text"
                                            name="codigo"
                                            id="codigo"
                                            value={codigoDescuento}
                                            onChange={(e) => {
                                                setCodigoDescuento(e.target.value);
                                                setDescuentoAplicado(null);
                                                setDiscountMessage("");
                                            }}
                                        />
                                        <button onClick={applyDiscountCode} disabled={isApplyingDiscount}>
                                            {isApplyingDiscount ? "..." : detail.verify}
                                        </button>
                                    </div>
                                )}
                                {discountMessage && <span className="turneraDiscountMessage">{discountMessage}</span>}
                            </div>
                            <button onClick={() => setStep(1)}>{detail.cancel}</button>
                        </div>
                        <div>
                            <p>{detail.yourData}</p>
                            <form>
                                <input style={{ border: dataError.nombreApellido ? '3px solid #F8773D' : null }} type="text" name="nombreApellido" id="nombreApellido" placeholder={isMobile ? detail.placeholders.name : detail.placeholders.fullName} value={nombreApellido} onChange={(e) => setNombreApellido(e.target.value)} />
                                {dataError.nombreApellido && <label htmlFor="nombreApellido">{errors('required')}</label>}
                                {isMobile && <input style={{ border: dataError.apellido ? '3px solid #F8773D' : null }} type="text" name="apellido" id="apellido" placeholder={detail.placeholders.lastName} value={apellido} onChange={(e) => setApellido(e.target.value)} />}
                                {isMobile && dataError.apellido && <label htmlFor="apellido">{errors('required')}</label>}
                                <input style={{ border: dataError.email ? '3px solid #F8773D' : null }} type="email" name="email" id="email" placeholder={detail.placeholders.email} value={email} onChange={(e) => setEmail(e.target.value)} />
                                {dataError.email && <label htmlFor="email">{errors('required')}</label>}
                                <input style={{ border: dataError.telefono ? '3px solid #F8773D' : null }} type="tel" name="telefono" id="telefono" placeholder={detail.placeholders.phone} value={telefono} onChange={(e) => setTelefono(e.target.value)} />
                                {dataError.telefono && <label htmlFor="telefono">{errors('required')}</label>}
                                {selectedChoiceOptions.length > 0 && (
                                    <fieldset className="turneraChoiceOptions" ref={choiceOptionsRef}>
                                        <legend>{detail.choiceOptions?.title || "Opciones"}</legend>
                                        {selectedChoiceOptions.map((option, index) => {
                                            const optionKey = getChoiceOptionKey(option, index);
                                            const values = getChoiceValues(option);
                                            const selectedAnswer = bookingChoiceAnswers[optionKey]?.label || "";
                                            const isOpen = openChoiceOption === optionKey;

                                            return (
                                                <div className="turneraChoiceOption" key={optionKey}>
                                                    <p>{option.name}</p>
                                                    <button
                                                        type="button"
                                                        className={`turneraChoiceSelect ${selectedAnswer ? "has-value" : ""}`.trim()}
                                                        aria-expanded={isOpen}
                                                        onClick={() => setOpenChoiceOption(isOpen ? null : optionKey)}
                                                    >
                                                        {selectedAnswer || detail.choiceOptions?.placeholder || "Respuestas"}
                                                    </button>
                                                    {isOpen && (
                                                        <div className="turneraChoiceDropdown">
                                                        {values.map((value, valueIndex) => {
                                                            const valueLabel = getChoiceValueLabel(value);
                                                            const valueKey = value?.id || valueLabel || valueIndex;
                                                            const isSelected = selectedAnswer === valueLabel;

                                                            return (
                                                                <button
                                                                    type="button"
                                                                    key={valueKey}
                                                                    className={isSelected ? "selected" : ""}
                                                                    onClick={() => handleChoiceAnswerChange(optionKey, option, value)}
                                                                >
                                                                    {valueLabel}
                                                                </button>
                                                            );
                                                        })}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </fieldset>
                                )}
                                {bookingDateError && <span className="turneraBookeoStatus turneraBookeoStatus--form">{bookingDateError}</span>}
                                {bookeoError && <span className="turneraBookeoStatus turneraBookeoStatus--form">{bookeoError}</span>}
                            </form>
                            <p>{detail.termsTitle}</p>
                            <p>{detail.terms[0]}</p>
                            <p>{detail.terms[1]}</p>
                            <p>{detail.terms[2]}</p>
                            <p>
                                <button onClick={() => {
                                    setAceptaTerminos(!aceptaTerminos);
                                    setDataError((prevError) => ({ ...prevError, aceptaTerminos: false }));
                                }}>{aceptaTerminos && <svg width="16" height="12" viewBox="0 0 16 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M5.28846 8.775L13.7635 0.3C13.9635 0.1 14.1968 0 14.4635 0C14.7301 0 14.9635 0.1 15.1635 0.3C15.3635 0.5 15.4635 0.737667 15.4635 1.013C15.4635 1.28833 15.3635 1.52567 15.1635 1.725L5.98846 10.925C5.78846 11.125 5.55513 11.225 5.28846 11.225C5.02179 11.225 4.78846 11.125 4.58846 10.925L0.288462 6.625C0.0884617 6.425 -0.00753846 6.18767 0.000461538 5.913C0.00846154 5.63833 0.112795 5.40067 0.313461 5.2C0.514128 4.99933 0.751795 4.89933 1.02646 4.9C1.30113 4.90067 1.53846 5.00067 1.73846 5.2L5.28846 8.775Z" fill="black" />
                                </svg>}
                                </button>
                                Acepto
                            </p>
                            {dataError.aceptaTerminos && <label className="turneraTermsError">{errors('required')}</label>}
                            {!isMobile && <button onClick={confirmBooking} disabled={isCreatingBooking}>{roomCard.book}</button>}
                            {isMobile && <div>
                                <button onClick={() => setStep(1)}>{detail.cancel}</button>
                                <button onClick={confirmBooking} disabled={isCreatingBooking}>{roomCard.book}</button>
                            </div>}
                        </div>
                    </article>
                    <p id="bookeo">Powered by <b>Bookeo</b></p>
                    <PreguntasTurneraComponent />
                </div>
            }

            {
                step === 3 && <div id="turneraStep3">
                    <article id="turneraStep3Card">
                        <h3>{confirmation.title}</h3>
                        <div>
                            <h3>{selectedRoomName}</h3>
                            <p>{selectedSiteLabel} <svg width="22" height="26" viewBox="0 0 22 26" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M18.2082 3.073C14.0429 -1.02433 7.28955 -1.02433 3.12422 3.073C2.13526 4.03918 1.34943 5.19331 0.812907 6.46755C0.276384 7.74178 0 9.11042 0 10.493C0 11.8756 0.276384 13.2442 0.812907 14.5185C1.34943 15.7927 2.13526 16.9468 3.12422 17.913L10.6656 25.333L18.2082 17.913C19.1972 16.9468 19.983 15.7927 20.5195 14.5185C21.0561 13.2442 21.3324 11.8756 21.3324 10.493C21.3324 9.11042 21.0561 7.74178 20.5195 6.46755C19.983 5.19331 19.1972 4.03918 18.2082 3.073ZM10.6656 13.9997C9.77489 13.9997 8.93889 13.653 8.30822 13.0237C7.68389 12.398 7.33325 11.5502 7.33325 10.6663C7.33325 9.78245 7.68389 8.93467 8.30822 8.309C8.93755 7.67967 9.77489 7.333 10.6656 7.333C11.5562 7.333 12.3936 7.67967 13.0229 8.309C13.6472 8.93467 13.9979 9.78245 13.9979 10.6663C13.9979 11.5502 13.6472 12.398 13.0229 13.0237C12.3936 13.653 11.5562 13.9997 10.6656 13.9997Z" fill="#0A001A" />
                            </svg>
                            </p>
                            {!isMobileStep3 && <p>
                                <svg width="22" height="24" viewBox="0 0 22 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M11.0015 0C17.0776 0 22.003 4.92537 22.003 11.0015C22.003 17.0776 17.0776 22.003 11.0015 22.003C4.92537 22.003 0 17.0776 0 11.0015C0 4.92537 4.92537 0 11.0015 0ZM11.0015 2.2003C8.66728 2.2003 6.42866 3.12757 4.77811 4.77811C3.12757 6.42866 2.2003 8.66728 2.2003 11.0015C2.2003 13.3357 3.12757 15.5743 4.77811 17.2249C6.42866 18.8754 8.66728 19.8027 11.0015 19.8027C13.3357 19.8027 15.5743 18.8754 17.2249 17.2249C18.8754 15.5743 19.8027 13.3357 19.8027 11.0015C19.8027 8.66728 18.8754 6.42866 17.2249 4.77811C15.5743 3.12757 13.3357 2.2003 11.0015 2.2003ZM11.0015 4.4006C11.271 4.40064 11.531 4.49956 11.7324 4.67862C11.9338 4.85768 12.0624 5.10442 12.0939 5.37203L12.1016 5.50075V10.546L15.0798 13.5241C15.2771 13.7221 15.3916 13.9878 15.4001 14.2672C15.4087 14.5465 15.3105 14.8187 15.1257 15.0284C14.9408 15.238 14.6831 15.3694 14.4048 15.3959C14.1266 15.4224 13.8487 15.342 13.6276 15.1711L13.5241 15.0798L10.2237 11.7793C10.0527 11.6082 9.94289 11.3855 9.91125 11.1456L9.90135 11.0015V5.50075C9.90135 5.20897 10.0173 4.92914 10.2236 4.72283C10.4299 4.51651 10.7097 4.4006 11.0015 4.4006Z" fill="black" />
                                </svg>
                                {selectedTimeLabel} <span>{selectedDateLabel}</span>
                            </p>}
                        </div>
                        {isMobileStep3 && <div>
                            <p>
                                <svg width="22" height="24" viewBox="0 0 22 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M11.0015 0C17.0776 0 22.003 4.92537 22.003 11.0015C22.003 17.0776 17.0776 22.003 11.0015 22.003C4.92537 22.003 0 17.0776 0 11.0015C0 4.92537 4.92537 0 11.0015 0ZM11.0015 2.2003C8.66728 2.2003 6.42866 3.12757 4.77811 4.77811C3.12757 6.42866 2.2003 8.66728 2.2003 11.0015C2.2003 13.3357 3.12757 15.5743 4.77811 17.2249C6.42866 18.8754 8.66728 19.8027 11.0015 19.8027C13.3357 19.8027 15.5743 18.8754 17.2249 17.2249C18.8754 15.5743 19.8027 13.3357 19.8027 11.0015C19.8027 8.66728 18.8754 6.42866 17.2249 4.77811C15.5743 3.12757 13.3357 2.2003 11.0015 2.2003ZM11.0015 4.4006C11.271 4.40064 11.531 4.49956 11.7324 4.67862C11.9338 4.85768 12.0624 5.10442 12.0939 5.37203L12.1016 5.50075V10.546L15.0798 13.5241C15.2771 13.7221 15.3916 13.9878 15.4001 14.2672C15.4087 14.5465 15.3105 14.8187 15.1257 15.0284C14.9408 15.238 14.6831 15.3694 14.4048 15.3959C14.1266 15.4224 13.8487 15.342 13.6276 15.1711L13.5241 15.0798L10.2237 11.7793C10.0527 11.6082 9.94289 11.3855 9.91125 11.1456L9.90135 11.0015V5.50075C9.90135 5.20897 10.0173 4.92914 10.2236 4.72283C10.4299 4.51651 10.7097 4.4006 11.0015 4.4006Z" fill="black" />
                                </svg>
                                {selectedTimeLabel}
                            </p>
                            <p>
                                {selectedDateLabel}
                            </p>
                        </div>}
                        <p>{confirmation.reservationNumber.before} <b>{reservationNumber}</b></p>
                        <p>{confirmation.price.before} <b>{formatPrice(totalPriceAmount)}</b></p>
                        <p>{confirmationEmailMessage}</p>
                        <p>{confirmation.spamNotice}</p>
                        <button type="button" onClick={printReservation}>{confirmation.print}</button>
                    </article>
                    <p id="bookeo">Powered by <b>Bookeo</b></p>

                    <section id="homeFourthSection">
                        <h2>OTRAS SALAS <br /> RECOMENDADAS</h2>

                        <div>
                            {
                                salasRandom.map(sala => (
                                    <article key={sala.nombre}>
                                        <Textura select={sala.textura} rotate="0deg" />
                                        <Image src={sala.imagen} alt="fourthSection card" width={372} height={328} />
                                        <div>
                                            <h3>{sala.nombre}</h3>
                                            <p>
                                                <span>{sala.cantidad} <FaUsers /></span>
                                                <span>{sala.tiempo} <TbClock /></span>
                                                <span>{commonCards('difficultyLabel')} <b>{sala.dificultad}</b></span>
                                            </p>
                                            <LinkComponent href={sala.link}>Info sala</LinkComponent>
                                        </div>
                                    </article>
                                ))
                            }
                        </div>

                        <LinkComponent className="button-g" href={'/recoleta'}>{commonButtons('viewAll')}<MdOutlineRemoveRedEye size={24} /></LinkComponent>
                    </section>
                </div>
            }
        </main>
    );
};
