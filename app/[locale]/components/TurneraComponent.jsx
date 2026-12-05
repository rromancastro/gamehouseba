"use client";
import {BookingConfirmation, ReservationHeader} from "./BookingConfirmation";
import { trackJourney } from "@/app/lib/bookingAnalytics.mjs";
import {downloadReservationPdf, getPdfCopy, escapeHtml} from "@/app/lib/reservationPdf.mjs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarComponent } from "./CalendarComponent";
import { PreguntasTurneraComponent } from "./PreguntasTurneraComponent";
import { Textura } from "./Textura";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { bookingStepPath, bookingStepFromPath } from "@/app/lib/bookingFlow";
import { getBookingPhoneError, normalizeBookingPhone } from "@/app/lib/bookingPhone";
import { EmpresasSeventhSection, HomeSeventhSection } from "../sections";
import { FaUsers } from "react-icons/fa";
import { PiMoonStarsFill } from "react-icons/pi";
import { TbClock } from "react-icons/tb";
import { MdOutlineRemoveRedEye } from "react-icons/md";
import { useIsMobile } from "../helpers/useIsMobile";
import { LinkComponent } from "./LinkComponent";
import { useLocale, useTranslations } from "next-intl";
import { useTranslatedSalas } from "../helpers/useTranslatedSalas";
import { fetchPublicPricing } from "@/app/lib/publicPricesClient";
import { estimateBookingPrice, getPriceForPlayers, parsePriceAmount } from "@/app/lib/bookingPricing.mjs";
import { BookingPriceSimulator } from "./BookingPriceSimulator";
import { BookingRoomCard } from "./BookingRoomCard";
import { BookingDateSelector } from "./BookingDateSelector";
import { getNextBookingCardDate, isBookingSlotAvailable, getBookingCardSlotKey as getSlotKey } from "@/app/lib/bookingCard.mjs";
import { loadPublicBookingAvailability } from "@/app/lib/availabilitySlots.mjs";
import { BOOKING_DEPOSIT_AMOUNT, formatBookingDepositAmount, requiresBookingDeposit } from "@/app/lib/bookingDepositPolicy.mjs";
import { createBookeoRequestError, getBookeoErrorMessage, shouldRefreshBookingAvailability } from "@/app/lib/bookeoRequestErrors.mjs";
import { getReservationCarouselImages as getSalaCarouselImages } from "@/app/lib/reservationCarouselImages.mjs";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_REGEX = /^[a-zA-Z\u00C0-\u00FF\s]{3,}$/;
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


const getPeopleCategoryId = (product, categories = []) => {
    const productCategory =
        product?.bookingLimits?.find((limit) => limit?.peopleCategoryId)?.peopleCategoryId ||
        product?.defaultRates?.find((rate) => rate?.peopleCategoryId)?.peopleCategoryId;

    if (productCategory) return productCategory;

    const settingsCategory = categories.find((category) => category?.peopleCategoryId || category?.id);
    return settingsCategory?.peopleCategoryId || settingsCategory?.id || null;
};

const fetchAllBookeoPages = async (params, signal) => {
    const items = [];
    let pageNavigationToken = "";
    let totalPages = 1;

    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
        const pageParams = new URLSearchParams(params);

        if (pageNumber > 1 && pageNavigationToken) {
            pageParams.set("pageNavigationToken", pageNavigationToken);
            pageParams.set("pageNumber", String(pageNumber));
        }

        const response = await fetch(`/api/bookeo?${pageParams.toString()}`, {
            signal,
            cache: "no-store",
        });
        const data = await response.json();

        if (!response.ok) {
            throw createBookeoRequestError(response, data);
        }

        items.push(...getArrayPayload(data));
        if (pageNumber === 1) {
            pageNavigationToken = data?.info?.pageNavigationToken || data?.pageNavigationToken || "";
            totalPages = Math.max(Number(data?.info?.totalPages || data?.totalPages || 1), 1);
            if (!pageNavigationToken) totalPages = 1;
        }
    }

    return items;
};

const isBookeoRateLimitError = (error) => error?.status === 429 || String(error?.message || "").includes("429");

const isPermissionDeniedError = (error) => error?.code === "permission-denied";

const salaAliases = {
    operacionMedellin: [
        "operacion medellin",
        "operation medellin",
        "operacion medellín",
    ],
    elOtroLado: [
        "el otro lado",
        "the other side",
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
        "the guardian of the shadows",
        "guardian of the shadows",
        "the dark knight",
        "dark knight",
    ],
    theBarberShop: [
        "the barber shop",
        "barber shop",
    ],
};

const turneraRoomOrder = [
    "theBarberShop",
    "laGranEstafa",
    "infiltrados",
    "guardian",
    "operacionMedellin",
    "paranaAirlines",
    "elOtroLado",
];

const getTurneraRoomOrder = (product) => {
    const index = turneraRoomOrder.indexOf(product.localSala?.key);
    return index === -1 ? turneraRoomOrder.length : index;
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

export const TurneraComponent = ({ bookingDepositsEnabled = false, bookingDepositAmount = BOOKING_DEPOSIT_AMOUNT } = {}) => {
    const locale = useLocale();
    const searchParams = useSearchParams();
    const pathname = usePathname();
    const t = useTranslations('booking');
    const theBarberShop = useTranslations('rooms.theBarberShop');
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

    const [showCalendar, setShowCalendar] = useState(false);
    const [showHorarios, setShowHorarios] = useState(false);
    const bookingScheduleRef = useRef(null);
    const timeButtonRef = useRef(null);
    const dateButtonRef = useRef(null);

    useEffect(() => {
        if (!showCalendar && !showHorarios) return;

        const closePanels = () => {
            setShowCalendar(false);
            setShowHorarios(false);
        };
        const onOutsidePointer = (event) => {
            if (!bookingScheduleRef.current?.contains(event.target)) closePanels();
        };
        const onEscape = (event) => {
            if (event.key !== 'Escape') return;
            closePanels();
            (showCalendar ? dateButtonRef : timeButtonRef).current?.focus();
        };

        document.addEventListener('pointerdown', onOutsidePointer);
        document.addEventListener('keydown', onEscape);
        return () => {
            document.removeEventListener('pointerdown', onOutsidePointer);
            document.removeEventListener('keydown', onEscape);
        };
    }, [showCalendar, showHorarios]);
    const [showCantidadJugadores, setShowCantidadJugadores] = useState(false);
    const [showIngresarCodigo, setShowIngresarCodigo] = useState(false);
    const [carouselIndexes, setCarouselIndexes] = useState({});

    const [sedeSeleccionada, setSedeSeleccionada] = useState('recoleta');

    const [fechaSeleccionada, setFechaSeleccionada] = useState(new Date());
    const [bookeoProducts, setBookeoProducts] = useState([]);
    const [bookeoSlots, setBookeoSlots] = useState([]);
    const [peopleCategories, setPeopleCategories] = useState([]);
    const [precios, setPrecios] = useState([]);
    const [cashDiscount, setCashDiscount] = useState(null);
    const [selectedSlot, setSelectedSlot] = useState(null);
    const [isLoadingProducts, setIsLoadingProducts] = useState(true);
    const [isLoadingSlots, setIsLoadingSlots] = useState(false);
    const [isLoadingPrices, setIsLoadingPrices] = useState(true);
    const [isCreatingBooking, setIsCreatingBooking] = useState(false);
    const [isApplyingDiscount, setIsApplyingDiscount] = useState(false);
    const [bookeoError, setBookeoError] = useState("");
    const [bookingSubmitError, setBookingSubmitError] = useState('');
    const [bookingRetrySeconds, setBookingRetrySeconds] = useState(0);
    const [bookingDateError, setBookingDateError] = useState("");
    const [availabilityRefreshVersion, setAvailabilityRefreshVersion] = useState(0);
    const lastSuccessfulSlotsRef = useRef([]);
    const lastAvailabilityRefreshAtRef = useRef(0);
    const availabilityRetryAtRef = useRef(0);
    const bookingSubmissionRef = useRef(false);
    const bookingFeedbackRef = useRef(null);
    const [discountMessage, setDiscountMessage] = useState("");
    const [createdBooking, setCreatedBooking] = useState(null);
    const [nombreApellido, setNombreApellido] = useState('');
    const [email, setEmail] = useState('');
    const [telefono, setTelefono] = useState('');
    const [cantidadJugadores, setCantidadJugadores] = useState(4);
    const [codigoDescuento, setCodigoDescuento] = useState("");
    const discountCodeRef = useRef(null);
    const skipDiscountFocusRef = useRef(false);
    const [descuentoAplicado, setDescuentoAplicado] = useState(null);
    const [bookingChoiceAnswers, setBookingChoiceAnswers] = useState({});
    const [choiceErrors, setChoiceErrors] = useState({});
    const [dataError, setDataError] = useState({
        nombreApellido: false,
        email: false,
        telefono: false,
    });

    useEffect(() => {
        if (bookingRetrySeconds <= 0) return;
        const timer = setTimeout(() => setBookingRetrySeconds((seconds) => Math.max(seconds - 1, 0)), 1000);
        return () => clearTimeout(timer);
    }, [bookingRetrySeconds]);

    useEffect(() => {
        if (bookingSubmitError) bookingFeedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, [bookingSubmitError]);

    const requestedStep = bookingStepFromPath(pathname);
    const step = requestedStep === 3 ? (createdBooking ? 3 : 1)
        : requestedStep === 2 ? (createdBooking ? 3 : selectedSlot ? 2 : 1) : 1;
    const lastTrackedStep = useRef(null);
    const setStep = (nextStep) => {
        const url = bookingStepPath(locale, nextStep) + window.location.search;
        if (window.location.pathname !== bookingStepPath(locale, nextStep)) {
            window.history.pushState(null, "", url);
        }
    };

    useEffect(() => {
        // Direct links/reloads have no in-memory selection or confirmation.
        // Never show a completed reservation based only on its URL.
        if (requestedStep !== step) {
            window.history.replaceState(null, "", bookingStepPath(locale, step) + window.location.search);
            return;
        }
        const key = `${locale}:${step}`;
        if (lastTrackedStep.current === key) return;
        lastTrackedStep.current = key;
        // Also covers client-side navigation into the booking flow while GTM
        // is deferred on an informational page. The event queues until it loads.
        window.gamehouseLoadTagManager?.();
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({
            event: "booking_step_view",
            booking_step: step,
            booking_step_name: ["", "room_selection", "customer_details", "completed"][step],
            page_path: bookingStepPath(locale, step),
        });
    }, [locale, requestedStep, step]);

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
                link: "/palermo/the-barber-shop",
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

    const activeSedeFilter = requestedSala?.sede || requestedSede;

    useEffect(() => {
        const nextSede = activeSedeFilter;
        if (!nextSede) return;

        setSedeSeleccionada(nextSede);
    }, [activeSedeFilter]);

    const productsToRender = useMemo(() => {
        return bookeoProducts
            .filter((product) => product?.shownToCustomers !== false)
            .filter((product) => product?.apiBookingsAllowed !== false)
            .map((product) => ({
                ...product,
                localSala: getSalaForProduct(product),
            }))
            .filter((product) => !requestedSala || product.localSala?.key === requestedSala.key)
            .filter((product) => !activeSedeFilter || product.localSala?.sede === activeSedeFilter)
            .sort((a, b) => {
                const orderDiff = getTurneraRoomOrder(a) - getTurneraRoomOrder(b);
                if (orderDiff !== 0) return orderDiff;

                return (a.localSala?.nombre || a.name || "").localeCompare(b.localSala?.nombre || b.name || "");
            });
    }, [activeSedeFilter, bookeoProducts, getSalaForProduct, requestedSala]);

    const slotsByProductId = useMemo(() => {
        return bookeoSlots.reduce((acc, slot) => {
            if (!slot?.productId || !slot?.startTime) return acc;
            if (!isSlotInSelectedDate(slot, fechaSeleccionada)) return acc;

            acc[slot.productId] = [...(acc[slot.productId] || []), slot];
            return acc;
        }, {});
    }, [bookeoSlots, fechaSeleccionada]);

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
        setChoiceErrors({});
    }, [selectedProduct?.productId, selectedSala?.key]);

    const selectedSlotRealDate = selectedSlot?.startTime ? new Date(selectedSlot.startTime) : fechaSeleccionada;
    const requiresDeposit = bookingDepositsEnabled && requiresBookingDeposit(selectedSlot?.startTime);
    const selectedTimeLabel = formatSlotTimeLabel(selectedSlot?.startTime);
    const selectedDateLabel = formatSlotDate(selectedSlotRealDate, locale);
    const fallbackUnitPriceAmount = getPriceAmount(selectedSlot, parsePriceAmount(detail.price.unit));
    const unitPriceAmount = getPriceForPlayers(precios, cantidadJugadores, fallbackUnitPriceAmount);
    const baseTotalPriceAmount = unitPriceAmount * cantidadJugadores;
    const discountAmount = getDiscountAmount(baseTotalPriceAmount, descuentoAplicado, cantidadJugadores);
    const totalPriceAmount = Math.max(baseTotalPriceAmount - discountAmount, 0);
    const trackBookingStep = (event) => trackJourney(event, {
        roomKey: selectedSala?.key,
        roomName: selectedRoomName,
        value: totalPriceAmount,
        onceKey: event === "view_item" ? undefined : `${selectedSlot?.productId}|${selectedSlot?.startTime}`,
    });
    const unitPriceLabel = formatPrice(unitPriceAmount);
    const cashCodeApplied = discountAmount > 0 && (descuentoAplicado?.codigo || descuentoAplicado?.code) === 'SOLO_EFECTIVO';
    const totalPriceLabel = cashCodeApplied
        ? `${detail.cashTotal} ${formatPrice(totalPriceAmount)}`
        : `${detail.cardTransferTotal} ${formatPrice(baseTotalPriceAmount)}`;
    const cashEstimate = estimateBookingPrice(precios, cantidadJugadores, cashDiscount);
    const cashTotal = isLoadingPrices ? null : cashEstimate?.cashTotal;
    const cashSaving = cashTotal == null ? null : cashEstimate.total - cashTotal;
    const formatCashPrice = (amount) => amount == null ? '—' : `$${new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'es-AR').format(amount)}`;

    useEffect(() => {
        if (!showIngresarCodigo) return;
        if (!skipDiscountFocusRef.current) discountCodeRef.current?.focus();
        skipDiscountFocusRef.current = false;
    }, [showIngresarCodigo]);
    const reservationNumber = getReservationNumber(createdBooking, selectedSlot, confirmation.reservationNumber.bold);
    const printReservation = async () => {
        if (typeof window === "undefined") return;

        const logoUrl = `${window.location.origin}/logo-email.png`;
        const discountCode = discountAmount > 0
            ? (descuentoAplicado?.codigo || descuentoAplicado?.code || descuentoAplicado?.id || codigoDescuento)
            : "";

        await downloadReservationPdf({
            siteAddress: selectedSala?.key === "theBarberShop"
                ? "Av. Santa Fe 4569, CABA"
                : "Paraná 1022, CABA",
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

                const pricing = await fetchPublicPricing();

                if (isMounted) {
                    setPrecios(pricing.prices);
                    setCashDiscount(pricing.cashDiscount);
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
            try {
                setIsLoadingSlots(true);
                lastAvailabilityRefreshAtRef.current = Date.now();

                const mergedSlots = await loadPublicBookingAvailability(fetchAllBookeoPages, controller.signal);
                if (controller.signal.aborted) return;

                lastSuccessfulSlotsRef.current = mergedSlots;
                lastAvailabilityRefreshAtRef.current = Date.now();
                availabilityRetryAtRef.current = 0;
                setBookeoSlots(mergedSlots);
                setBookeoError('');
            } catch (error) {
                if (!controller.signal.aborted && error.name !== "AbortError") {
                    if (isBookeoRateLimitError(error)) {
                        availabilityRetryAtRef.current = Date.now() + (error.retryAfter || 60) * 1000;
                    }
                    if (isBookeoRateLimitError(error) && lastSuccessfulSlotsRef.current.length > 0) {
                        setBookeoSlots(lastSuccessfulSlotsRef.current);
                        return;
                    }

                    setBookeoError(error.message);
                }
            } finally {
                if (!controller.signal.aborted) setIsLoadingSlots(false);
            }
        };

        getSlots();

        return () => controller.abort();
    }, [availabilityRefreshVersion]);

    useEffect(() => {
        const refreshWhenReturning = () => {
            if (document.visibilityState === "hidden") return;
            if (Date.now() < availabilityRetryAtRef.current) return;
            if (Date.now() - lastAvailabilityRefreshAtRef.current < 60_000) return;
            lastAvailabilityRefreshAtRef.current = Date.now();
            setAvailabilityRefreshVersion((version) => version + 1);
        };

        window.addEventListener("focus", refreshWhenReturning);
        document.addEventListener("visibilitychange", refreshWhenReturning);
        return () => {
            window.removeEventListener("focus", refreshWhenReturning);
            document.removeEventListener("visibilitychange", refreshWhenReturning);
        };
    }, []);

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

    const openBookingSlot = (product, slot) => {
        if (!isBookingSlotAvailable(slot)) return;
        const room = product.localSala || getSalaForProduct(product);
        const capacity = getCapacityRange(room?.cantidad);
        const players = Math.min(Math.max(cantidadJugadores, capacity.min), capacity.max);
        const unitPrice = getPriceForPlayers(precios, players, getPriceAmount(slot, parsePriceAmount(detail.price.unit)));
        selectSlot(product, slot);
        setCreatedBooking(null);
        const tracking = {
            roomKey: room?.key,
            roomName: room?.nombre || product.name,
            value: unitPrice * players,
            onceKey: getProductId(product) + "|" + slot.startTime,
        };
        trackJourney("view_item", tracking);
        trackJourney("add_to_cart", tracking);
        setStep(2);
    };

    const applyDiscountCode = async (code = codigoDescuento) => {
        if (isApplyingDiscount) return;
        const normalizedCode = code.trim().toUpperCase();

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
        if (bookingSubmissionRef.current || bookingRetrySeconds > 0) return;
        const nombreInvalido = !NAME_REGEX.test(nombreApellido.trim());
        const emailInvalido = !EMAIL_REGEX.test(email.trim());
        const telefonoInvalido = getBookingPhoneError(telefono);
        const missingChoices = Object.fromEntries(selectedChoiceOptions
            .map((option, index) => getChoiceOptionKey(option, index))
            .filter((key) => !bookingChoiceAnswers[key]?.label)
            .map((key) => [key, true]));
        setChoiceErrors(missingChoices);

        if (nombreInvalido || emailInvalido || telefonoInvalido || Object.keys(missingChoices).length > 0) {
            setDataError({
                nombreApellido: nombreInvalido,
                email: emailInvalido,
                telefono: telefonoInvalido,
            });
            return;
        }

        setDataError({
            nombreApellido: false,
            email: false,
            telefono: false,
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
        const firstName = nameParts[0];
        const lastName = nameParts.slice(1).join(" ") || nameParts[0];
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
                        number: normalizeBookingPhone(telefono),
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
            bookingSubmissionRef.current = true;
            setIsCreatingBooking(true);
            setBookingSubmitError('');
            setCreatedBooking(null);
            trackBookingStep("begin_checkout");

            const response = await fetch("/api/bookeo?notifyUsers=true&notifyCustomer=true", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ ...bookingPayload, bookingStartTime: selectedSlot.startTime, locale }),
            });
            const data = await response.json();

            if (!response.ok) {
                throw createBookeoRequestError(response, data);
            }

            if (data.requiresDeposit && data.checkout_url) {
                window.location.assign(data.checkout_url);
                return;
            }

            setCreatedBooking(data);
            const bookingNumber = data.bookingNumber;
            // eslint-disable-next-line react-hooks/immutability -- GTM requires a shared browser event queue.
            window.dataLayer = window.dataLayer || [];
            window.dataLayer.push({
                event: "booking_purchase",
                event_id: "bk_" + bookingNumber,
                transaction_id: bookingNumber,
                value: totalPriceAmount,
                currency: "ARS",
                content_name: selectedRoomName,
                num_items: cantidadJugadores,
            });
            setStep(3);
        } catch (error) {
            setBookingSubmitError(error.message || "No se pudo crear la reserva en Bookeo.");
            if (isBookeoRateLimitError(error)) setBookingRetrySeconds(Math.ceil(error.retryAfter || 60));
            if (shouldRefreshBookingAvailability(error)) setAvailabilityRefreshVersion((version) => version + 1);
        } finally {
            bookingSubmissionRef.current = false;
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
        setChoiceErrors((previous) => ({ ...previous, [optionKey]: false }));
    };

    return (
        <main id="turneraComponent">
            {step !== 2 && <ReservationHeader />}
            {step === 1 && <div id="turneraStep1">
                <section id="turneraStep1SelectContainer">
                    <BookingDateSelector value={fechaSeleccionada} maxDate={fechaMaximaReserva}
                        onChange={setFechaSeleccionada} onInvalidDate={validarFechaReserva} />
                    {bookingDateError && <p className="turneraBookeoStatus">{bookingDateError}</p>}
                    {bookeoError && <p className="turneraBookeoStatus">{bookeoError}</p>}
                    {(isLoadingProducts || isLoadingSlots) && <p className="turneraBookeoStatus">Cargando disponibilidad...</p>}
                    {!isLoadingProducts && !bookingDateError && !bookeoError && productsToRender.length === 0 && (
                        <p className="turneraBookeoStatus">No hay salas disponibles para esta sede.</p>
                    )}
                    {fechaSeleccionada.getDay() === 6 && <p className="turneraSaturdayNotice" role="status">
                        {t("saturdayNotice")}
                    </p>}
                    <div id="cardsContainer">
                        {productsToRender.map((product) => {
                            const productId = getProductId(product);
                            const slots = [...(slotsByProductId[productId] || [])]
                                .sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
                            const images = getSalaCarouselImages(product.localSala?.imagen);
                            return <BookingRoomCard
                                key={productId}
                                product={product}
                                roomName={product.localSala?.nombre || product.name}
                                siteLabel={roomCard.sites?.[product.localSala?.sede] || roomCard.site}
                                capacity={getCapacityRange(product.localSala?.cantidad)}
                                image={images[carouselIndexes[productId] || 0]}
                                imageCount={images.length}
                                slots={slots}
                                date={fechaSeleccionada}
                                selectedSlot={selectedSlot}
                                loading={isLoadingProducts || isLoadingSlots}
                                availabilityError={Boolean(bookeoError || bookingDateError)}
                                canGoNextDay={!estaFueraDelRangoReserva(getNextBookingCardDate(fechaSeleccionada))}
                                onPreviousImage={() => changeCarouselImage(productId, -1, images.length)}
                                onNextImage={() => changeCarouselImage(productId, 1, images.length)}
                                onSelectSlot={(slot) => openBookingSlot(product, slot)}
                                onNextDay={diaSiguiente}
                                formatTime={formatSlotTimeLabel}
                                isNightSlot={isTrasnocheSlot}
                            />;
                        })}
                    </div>
                    {requestedSala && productsToRender.length === 1 && <Link className="turneraViewAllRooms" href={bookingStepPath(locale, 1)}>
                        {t('viewAllRooms')}
                    </Link>}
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
                            <div ref={bookingScheduleRef}>
                                <button type="button" ref={timeButtonRef} aria-expanded={showHorarios} aria-controls="horariosContainer" onClick={() => {
                                    setShowCalendar(false);
                                    setShowHorarios((open) => !open);
                                }}><svg width="22" height="22" viewBox="0 0 22 22" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M11.0015 0C17.0776 0 22.003 4.92537 22.003 11.0015C22.003 17.0776 17.0776 22.003 11.0015 22.003C4.92537 22.003 0 17.0776 0 11.0015C0 4.92537 4.92537 0 11.0015 0ZM11.0015 2.2003C8.66728 2.2003 6.42866 3.12757 4.77811 4.77811C3.12757 6.42866 2.2003 8.66728 2.2003 11.0015C2.2003 13.3357 3.12757 15.5743 4.77811 17.2249C6.42866 18.8754 8.66728 19.8027 11.0015 19.8027C13.3357 19.8027 15.5743 18.8754 17.2249 17.2249C18.8754 15.5743 19.8027 13.3357 19.8027 11.0015C19.8027 8.66728 18.8754 6.42866 17.2249 4.77811C15.5743 3.12757 13.3357 2.2003 11.0015 2.2003ZM11.0015 4.4006C11.271 4.40064 11.531 4.49956 11.7324 4.67862C11.9338 4.85768 12.0624 5.10442 12.0939 5.37203L12.1016 5.50075V10.546L15.0798 13.5241C15.2771 13.7221 15.3916 13.9878 15.4001 14.2672C15.4087 14.5465 15.3105 14.8187 15.1257 15.0284C14.9408 15.238 14.6831 15.3694 14.4048 15.3959C14.1266 15.4224 13.8487 15.342 13.6276 15.1711L13.5241 15.0798L10.2237 11.7793C10.0527 11.6082 9.94289 11.3855 9.91125 11.1456L9.90135 11.0015V5.50075C9.90135 5.20897 10.0173 4.92914 10.2236 4.72283C10.4299 4.51651 10.7097 4.4006 11.0015 4.4006Z" fill="black" />
                                </svg>
                                    {selectedTimeLabel}</button>
                                <button type="button" ref={dateButtonRef} aria-expanded={showCalendar} aria-controls="calendarContainer" onClick={() => {
                                    setShowHorarios(false);
                                    setShowCalendar((open) => !open);
                                }}>
                                    {selectedDateLabel}
                                </button>
                                {showCalendar && <CalendarComponent fechaDeEntrega={fechaSeleccionada} setFechaDeEntrega={setFechaSeleccionada} setShowCalendar={setShowCalendar} onInvalidDate={validarFechaReserva} maxDate={fechaMaximaReserva} />}
                                {showHorarios && <div id="horariosContainer" role="group" aria-label={roomCard.selectTime}>
                                    {selectedProductSlots.map((slot) => {
                                        const isAvailable = isBookingSlotAvailable(slot);
                                        const isSelected = getSlotKey(selectedSlot) === getSlotKey(slot);
                                        const isTrasnoche = isTrasnocheSlot(slot.startTime);

                                        return (
                                            <button
                                                key={`${slot.productId}-${getSlotKey(slot)}`}
                                                type="button"
                                                className={`bookingRoomCard__slot${isSelected ? " bookingRoomCard__slot--selected" : ""}${isTrasnoche ? " bookingRoomCard__slot--night" : ""}`}
                                                onClick={() => {
                                                    if (!selectedProduct || !isAvailable) return;
                                                    selectSlot(selectedProduct, slot);
                                                    setShowHorarios(false);
                                                }}
                                                disabled={!isAvailable}
                                                aria-pressed={isSelected}
                                                aria-label={t(`roomCard.${isTrasnoche ? "nightSlotLabel" : "slotLabel"}`, { time: formatSlotTimeLabel(slot.startTime), status: isAvailable ? roomCard.available : roomCard.unavailable })}
                                            >
                                                {isTrasnoche && <PiMoonStarsFill aria-hidden="true" />}
                                                {formatSlotTimeLabel(slot.startTime)}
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
                                {discountAmount > 0 && <span className="turneraDiscountSummary">
                                    {detail.subtotal} {formatPrice(baseTotalPriceAmount)}
                                    <b>-{formatPrice(discountAmount)}</b>
                                </span>}
                                {totalPriceLabel}
                            </p>
                            <aside className="turneraCashOffer" aria-label={detail.cashOffer.title}>
                                {isMobile && <div className="turneraMobilePlayers">
                                    <span>{detail.players}</span>
                                    <button type="button" aria-label={t('detail.removePlayer')} disabled={cantidadJugadores <= selectedCapacity.min} onClick={reducirCantidadJugadores}>−</button>
                                    <strong aria-live="polite">{cantidadJugadores}</strong>
                                    <button type="button" aria-label={t('detail.addPlayer')} disabled={cantidadJugadores >= selectedCapacity.max} onClick={aumentarCantidadJugadores}>+</button>
                                </div>}
                                <div className="turneraCashOffer__summary">
                                    <div>
                                        <p>{detail.cashOffer.title}</p>
                                        <strong className="turneraCashOffer__price">{formatCashPrice(cashTotal)}</strong>
                                    </div>
                                    {cashSaving != null && <span className="turneraCashOffer__saving">{t('detail.cashOffer.saving', { amount: formatCashPrice(cashSaving) })}</span>}
                                    {isMobile && <div className="turneraMobileCardPrice">
                                        <p>{t('detail.cardTransferLabel')}</p>
                                        <strong>{isLoadingPrices ? '...' : formatCashPrice(baseTotalPriceAmount)}</strong>
                                    </div>}
                                </div>
                                <div className="turneraCashOffer__coupon">
                                    <div><p>{detail.cashOffer.code}</p><strong>SOLO_EFECTIVO</strong></div>
                                    <button type="button" disabled={isApplyingDiscount} aria-busy={isApplyingDiscount} onClick={() => {
                                        setCodigoDescuento('SOLO_EFECTIVO');
                                        setDescuentoAplicado(null);
                                        setDiscountMessage('');
                                        skipDiscountFocusRef.current = !showIngresarCodigo;
                                        setShowIngresarCodigo(true);
                                        void applyDiscountCode('SOLO_EFECTIVO');
                                    }}>{isApplyingDiscount ? '...' : detail.cashOffer.use}</button>
                                </div>
                            </aside>
                            <p className="turneraPromoQuestion">{detail.promoQuestion}</p>
                            <div>
                                <button onClick={() => setShowIngresarCodigo(!showIngresarCodigo)}>{isMobile ? detail.enterOtherCode : detail.enterCode} <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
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
                                            ref={discountCodeRef}
                                            value={codigoDescuento}
                                            onChange={(e) => {
                                                setCodigoDescuento(e.target.value);
                                                setDescuentoAplicado(null);
                                                setDiscountMessage("");
                                            }}
                                        />
                                        <button onClick={() => applyDiscountCode()} disabled={isApplyingDiscount}>
                                            {isApplyingDiscount ? "..." : detail.verify}
                                        </button>
                                    </div>
                                )}
                                {discountMessage && <span className="turneraDiscountMessage">{discountMessage}{discountAmount > 0 && !cashCodeApplied && ` · ${detail.discountedTotal} ${formatPrice(totalPriceAmount)}`}</span>}
                            </div>
                            <button onClick={() => setStep(1)}>{detail.cancel}</button>
                            {isMobile && <header className="turneraMobileHeading">
                                <h3>{selectedRoomName}</h3>
                                <button type="button" onClick={() => setStep(1)}>{t('detail.change')}</button>
                                <p>{selectedDateLabel} · {selectedTimeLabel} · {selectedSiteLabel}</p>
                            </header>}
                        </div>
                        <div>
                            <p>{detail.yourData}</p>
                            <form autoComplete="on">
                                <input style={{ border: dataError.nombreApellido ? '3px solid #F8773D' : null }} type="text" name="nombreApellido" id="nombreApellido" autoComplete="name" aria-label={detail.placeholders.fullName} placeholder={detail.placeholders.fullName} value={nombreApellido} onChange={(e) => setNombreApellido(e.target.value)} />
                                {dataError.nombreApellido && <label htmlFor="nombreApellido">{errors('required')}</label>}
                                <input style={{ border: dataError.email ? '3px solid #F8773D' : null }} type="email" name="email" id="email" autoComplete="email" aria-label={detail.placeholders.email} placeholder={detail.placeholders.email} value={email} onChange={(e) => setEmail(e.target.value)} />
                                {dataError.email && <label htmlFor="email">{errors('required')}</label>}
                                <input style={{ border: dataError.telefono ? '3px solid #F8773D' : null }} type="tel" name="telefono" id="telefono" autoComplete="tel" aria-label={detail.placeholders.phone} placeholder={detail.placeholders.phone} value={telefono} onChange={(e) => setTelefono(e.target.value)} />
                                {dataError.telefono && <label htmlFor="telefono">{dataError.telefono === 'required' ? errors('required') : t(`detail.phoneErrors.${dataError.telefono}`)}</label>}
                                {selectedChoiceOptions.length > 0 && (
                                    <fieldset className="turneraChoiceOptions">
                                        <legend>{detail.choiceOptions?.title || "Opciones"}</legend>
                                        {selectedChoiceOptions.map((option, index) => {
                                            const optionKey = getChoiceOptionKey(option, index);
                                            const values = getChoiceValues(option);
                                            const selectedAnswer = bookingChoiceAnswers[optionKey]?.label || "";

                                            return (
                                                <div className="turneraChoiceOption" data-binary={values.length === 2 || undefined} key={optionKey}>
                                                    <p id={`choice-title-${index}`}>{option.name}</p>
                                                        <div className="turneraChoiceButtons" role="group"
                                                            aria-labelledby={`choice-title-${index}`}
                                                            aria-describedby={choiceErrors[optionKey] ? `choice-error-${index}` : undefined}
                                                            data-invalid={choiceErrors[optionKey] || undefined}>
                                                        {values.map((value, valueIndex) => {
                                                            const valueLabel = getChoiceValueLabel(value);
                                                            const valueKey = value?.id || valueLabel || valueIndex;
                                                            const isSelected = selectedAnswer === valueLabel;

                                                            return (
                                                                <button
                                                                    type="button"
                                                                    key={valueKey}
                                                                    className={isSelected ? "selected" : ""}
                                                                    aria-pressed={isSelected}
                                                                    onClick={() => handleChoiceAnswerChange(optionKey, option, value)}
                                                                >
                                                                    {valueLabel}
                                                                </button>
                                                            );
                                                        })}
                                                        </div>
                                                    {choiceErrors[optionKey] && <span className="turneraChoiceError" id={`choice-error-${index}`} role="alert">{errors('required')}</span>}
                                                </div>
                                            );
                                        })}
                                    </fieldset>
                                )}
                                {bookingDateError && <span className="turneraBookeoStatus turneraBookeoStatus--form">{bookingDateError}</span>}
                                {bookeoError && <span className="turneraBookeoStatus turneraBookeoStatus--form">{bookeoError}</span>}
                            </form>
                            <p className="turneraTermsTitle">{detail.termsTitle}</p>
                            <p className="turneraTermsText">{detail.terms[0]}</p>
                            <p className="turneraTermsText">{detail.terms[1]}</p>
                            <p className="turneraTermsText">{detail.terms[2]}</p>
                            {bookingSubmitError && <p className="turneraBookingSubmitError" role="alert" ref={bookingFeedbackRef}>
                                {bookingSubmitError}{bookingRetrySeconds > 0 && ` Podés volver a intentar en ${bookingRetrySeconds} segundos.`}
                            </p>}
                            {!isMobile && (requiresDeposit ? <div className="turneraDepositActions">
                                <span id="bookingDepositNotice">Te redireccionaremos a MercadoPago para que abones una seña de {formatBookingDepositAmount(bookingDepositAmount)}</span>
                                <button onClick={confirmBooking} disabled={isCreatingBooking || bookingRetrySeconds > 0} aria-describedby="bookingDepositNotice">{roomCard.book}</button>
                            </div> : <button onClick={confirmBooking} disabled={isCreatingBooking || bookingRetrySeconds > 0}>{roomCard.book}</button>)}
                            {isMobile && requiresDeposit && <span className="turneraDepositNotice" id="bookingDepositNotice">Te redireccionaremos a MercadoPago para que abones una seña de {formatBookingDepositAmount(bookingDepositAmount)}</span>}
                            {isMobile && <div className="turneraMobileActions">
                                <button onClick={confirmBooking} disabled={isCreatingBooking || bookingRetrySeconds > 0} aria-describedby={requiresDeposit ? "bookingDepositNotice" : undefined}>{roomCard.book}</button>
                                <p className="turneraTaxNotice">{t('detail.taxNotice')}</p>
                                <button type="button" onClick={() => setStep(1)}>{t('detail.back')}</button>
                            </div>}
                            {!isMobile && <p className="turneraTaxNotice">{t('detail.taxNotice')}</p>}
                        </div>
                    </article>
                    <p id="bookeo">Powered by <b>Bookeo</b></p>
                    <PreguntasTurneraComponent />
                </div>
            }

            {
                step === 3 && <BookingConfirmation roomName={selectedRoomName} siteLabel={selectedSiteLabel}
                    timeLabel={selectedTimeLabel} dateLabel={selectedDateLabel} reservationNumber={reservationNumber}
                    totalAmount={totalPriceAmount} email={email} onPrint={printReservation} recommendedRooms={salasRandom}
                    roomKey={selectedSala?.key} players={cantidadJugadores} startTime={selectedSlot?.startTime} endTime={selectedSlot?.endTime}
                    siteAddress={selectedSala?.key === 'theBarberShop' ? 'Av. Santa Fe 4569, CABA' : 'Paraná 1022, CABA'}
                    cashDiscountAvailable={Boolean(cashDiscount)} cashCodeApplied={cashCodeApplied} />
            }
        </main>
    );
};
