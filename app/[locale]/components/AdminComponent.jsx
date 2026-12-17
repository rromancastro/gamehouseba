"use client";


import { listenAuthState, loginWithEmail, logout } from "@/app/lib/auth";
import { listenBookingStatuses } from "@/app/lib/adminDataClient.mjs";
import { useEffect, useMemo, useRef, useState } from "react";
import Calendar from "react-calendar";
import AdminPopupSettings from "./AdminPopupSettings";
import AdminBirthdays from "./AdminBirthdays";
import AdminVenueHours from "./AdminVenueHours";
import AdminReservasRoomHeader from "./AdminReservasRoomHeader";
import AdminExpenses from "./AdminExpenses";
import BookingPhotoButton from "./BookingPhotoButton";
import BookingPhoneEditor from "./BookingPhoneEditor";
import { FaWhatsapp } from "react-icons/fa";

const giftCardFields = [
    ["codigo-gift-card", "Codigo"],
    ["nombre-cliente", "Nombre cliente"],
    ["apellido-cliente", "Apellido cliente"],
    ["email-cliente", "Email cliente"],
    ["telefono-cliente", "Telefono cliente"],
    ["direccion-cliente", "Direccion cliente"],
    ["nombre-destinatario", "Nombre destinatario"],
    ["email-destinatario", "Email destinatario"],
    ["fecha-compra", "Fecha compra"],
    ["fecha-activacion", "Fecha activacion", "fecha-entrega"],
    ["monto", "Monto pagado"],
    ["cantidad-personas", "Personas seleccionadas"],
    ["email-comprador-enviado", "Email comprador enviado"],
    ["email-comprador-error", "Error email comprador"],
    ["email-destinatario-enviado", "Email destinatario enviado"],
    ["email-destinatario-error", "Error email destinatario"],
];

const precioFields = [
    ["cantidad", "Cantidad"],
    ["precio", "Precio unitario"],
];

const getArrayPayload = (payload) => {
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.data)) return payload.data;
    if (Array.isArray(payload?.data?.items)) return payload.data.items;
    if (Array.isArray(payload?.items)) return payload.items;
    return [];
};

const getBookeoErrorMessage = (payload, fallbackMessage) => {
    const details = payload?.details;
    const detailMessage = details?.message || details?.error || details?.errorMessage || details?.details?.message;

    if (detailMessage) return detailMessage;
    if (payload?.message) return payload.message;
    if (payload?.error && payload.error !== "BOOKEO_REQUEST_FAILED") return payload.error;
    if (payload?.status) return `${fallbackMessage} Bookeo respondio con estado ${payload.status}.`;

    return fallbackMessage;
};

const fetchAllAdminBookeoPages = async (params, token, signal) => {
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
            headers: { Authorization: `Bearer ${token}` },
            signal,
            cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) throw new Error(getBookeoErrorMessage(data, "No se pudo consultar Bookeo."));

        items.push(...getArrayPayload(data));
        if (pageNumber === 1) {
            pageNavigationToken = data?.info?.pageNavigationToken || data?.pageNavigationToken || "";
            totalPages = Math.max(Number(data?.info?.totalPages || data?.totalPages || 1), 1);
            if (!pageNavigationToken) totalPages = 1;
        }
    }

    return items;
};

const getDateInputValue = (date = new Date()) => {
    const parsedDate = new Date(date);

    return `${parsedDate.getFullYear()}-${String(parsedDate.getMonth() + 1).padStart(2, "0")}-${String(parsedDate.getDate()).padStart(2, "0")}`;
};

const getDateFromInputValue = (dateValue) => {
    const [year, month, day] = dateValue.split("-").map(Number);
    return new Date(year, month - 1, day);
};

const formatReservaDateLabel = (dateValue) => {
    const parsedDate = getDateFromInputValue(dateValue);

    return new Intl.DateTimeFormat("es-AR", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
    }).format(parsedDate);
};

const formatReservasMonthYear = (_, date) => {
    const month = new Intl.DateTimeFormat("es-AR", { month: "long" }).format(date);
    const year = new Intl.DateTimeFormat("es-AR", { year: "numeric" }).format(date);

    return `${month} ${year}`.toUpperCase();
};

const formatReservasWeekday = (_, date) =>
    new Intl.DateTimeFormat("es-AR", { weekday: "short" })
        .format(date)
        .replace(".", "")
        .slice(0, 3)
        .toUpperCase();

const RESERVAS_BUSINESS_DAY_START_HOUR = 2;

const getDayRange = (dateValue) => {
    const [year, month, day] = dateValue.split("-").map(Number);
    const start = new Date(year, month - 1, day, RESERVAS_BUSINESS_DAY_START_HOUR, 0, 0, 0);
    const end = new Date(year, month - 1, day + 1, RESERVAS_BUSINESS_DAY_START_HOUR, 0, 0, 0);

    return {
        startTime: start.toISOString(),
        endTime: end.toISOString(),
    };
};

const getFirestoreReservaStatusRange = (dateValue) => {
    const startDate = getDateFromInputValue(dateValue);
    const endDate = new Date(startDate);
    endDate.setDate(startDate.getDate() + 1);
    const startDay = getDateInputValue(startDate);
    const endDay = getDateInputValue(endDate);
    const hour = String(RESERVAS_BUSINESS_DAY_START_HOUR).padStart(2, "0");

    return {
        startTime: `${startDay}T${hour}:00:00-03:00`,
        endTime: `${endDay}T${hour}:00:00-03:00`,
    };
};

const getProductId = (product) => product?.productId || product?.id || product?.productCode;

const RECOLETA_ROOM_ORDER = [
    "infiltrados",
    "el otro lado",
    "operacion medellin",
    "el guardian de la noche",
    "parana airlines",
    "la gran estafa",
];

const getProductSearchText = (product) => [
    product?.name,
    product?.productCode,
    product?.productId,
    product?.id,
].filter(Boolean).join(" ");

const isPalermoProduct = (product) => {
    return normalizeOptionText(getProductSearchText(product)).includes("barber");
};

const getRecoletaRoomOrder = (product) => {
    const productText = normalizeOptionText(getProductSearchText(product));
    const index = RECOLETA_ROOM_ORDER.findIndex((roomName) => productText.includes(roomName));

    return index === -1 ? RECOLETA_ROOM_ORDER.length : index;
};

const isLaGranEstafaProduct = (product) => (
    normalizeOptionText(getProductSearchText(product)).includes("la gran estafa")
);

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

const isBookingCanceled = (booking) => {
    const status = String(
        booking?.status ||
        booking?.state ||
        booking?.bookingStatus ||
        booking?.cancellationStatus ||
        ""
    ).toLowerCase();

    return Boolean(
        booking?.canceled ||
        booking?.cancelled ||
        booking?.canceledTime ||
        booking?.cancelledTime ||
        booking?.cancellationTime ||
        booking?.cancellationDate ||
        status.includes("cancel")
    );
};

const getEffectiveReservaEstado = (reservaStatuses, reservaId, booking) => {
    if (isBookingCanceled(booking)) return "cancelado";

    const storedEstado = reservaStatuses[reservaId];
    return storedEstado === "confirmado" || storedEstado === "cancelado" ? storedEstado : "pendiente";
};

const shouldPreferBookingForCell = (currentBooking, nextBooking) => {
    if (!currentBooking) return true;

    const currentCanceled = isBookingCanceled(currentBooking);
    const nextCanceled = isBookingCanceled(nextBooking);

    if (currentCanceled !== nextCanceled) return currentCanceled && !nextCanceled;

    return getBookingCreatedTimestamp(nextBooking) > getBookingCreatedTimestamp(currentBooking);
};

const getBookingCellKey = (booking) => {
    const productId = getBookingProductId(booking);
    const timeKey = getSlotTimeKey(getBookingStartTime(booking));

    return productId && timeKey ? `${productId}-${timeKey}` : "";
};

const getBookingKey = (booking) =>
    String(booking?.bookingNumber || booking?.id || booking?.bookingId || `${getBookingProductId(booking)}-${getBookingStartTime(booking)}`);

const getSlotTimeKey = (time) => {
    if (!time) return "";

    const date = new Date(time);
    return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
};

const formatSlotTimeLabel = (time) => {
    if (!time) return "";

    const date = new Date(time);
    const hours = date.getHours();
    const hour12 = hours % 12 || 12;
    const minutes = String(date.getMinutes()).padStart(2, "0");
    const period = hours < 12 ? "a.m." : "p.m.";

    return `${hour12}:${minutes} ${period}`;
};

const getSlotBusinessSortValue = (time) => {
    if (!time) return 0;

    const date = new Date(time);
    const minutes = date.getHours() * 60 + date.getMinutes();
    const businessDayStartMinutes = RESERVAS_BUSINESS_DAY_START_HOUR * 60;

    return minutes < businessDayStartMinutes ? minutes + 24 * 60 : minutes;
};

const compareSlotTimes = (timeA, timeB) => getSlotBusinessSortValue(timeA) - getSlotBusinessSortValue(timeB);

const formatDateTime = (value) => {
    if (!value) return "-";

    const parsedDate = typeof value?.toDate === "function" ? value.toDate() : new Date(value);
    if (Number.isNaN(parsedDate.getTime())) return String(value);

    return new Intl.DateTimeFormat("es-AR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    }).format(parsedDate);
};

const getCreatedAt = (booking) =>
    booking?.createdTime ||
    booking?.creationTime ||
    booking?.createdAt ||
    booking?.dateCreated ||
    booking?.creationDate ||
    booking?.created;

const wasCreatedInLast24Hours = (booking) => {
    const createdAt = getCreatedAt(booking);
    if (!createdAt) return false;

    const createdDate = new Date(createdAt);
    if (Number.isNaN(createdDate.getTime())) return false;

    return Date.now() - createdDate.getTime() <= 24 * 60 * 60 * 1000;
};

const getBookingCreatedTimestamp = (booking) => {
    const createdAt = getCreatedAt(booking);
    if (!createdAt) return 0;

    const createdDate = new Date(createdAt);
    return Number.isNaN(createdDate.getTime()) ? 0 : createdDate.getTime();
};

const getCustomerName = (booking) => {
    const customer = booking?.customer || booking?.customerDetails || booking?.participants?.customer;
    const nameCandidates = [
        customer?.fullName,
        customer?.name,
        `${customer?.firstName || ""} ${customer?.lastName || ""}`.trim(),
        booking?.customerName,
        booking?.title,
    ];

    return nameCandidates.find(Boolean) || "Sin nombre";
};

const getCustomerIdentity = (booking) => {
    const customer = booking?.customer || booking?.customerDetails || booking?.participants?.customer;
    const identityCandidates = [
        customer?.email,
        customer?.emailAddress,
        booking?.customerEmail,
        booking?.email,
        customer?.phone,
        customer?.phoneNumber,
        customer?.mobilePhone,
        booking?.customerPhone,
        booking?.phone,
        getCustomerName(booking),
    ];
    const identity = identityCandidates.find(Boolean) || "";

    return normalizeOptionText(identity).replace(/[^a-z0-9]+/g, "");
};

const getParticipantsCount = (booking) => {
    const numbers = booking?.participants?.numbers || booking?.participants || booking?.peopleNumbers || [];

    if (Array.isArray(numbers)) {
        const total = numbers.reduce((acc, participant) => acc + Number(participant?.number || participant?.count || participant?.quantity || 0), 0);
        if (total > 0) return total;
    }

    return Number(booking?.participantsNumber || booking?.numParticipants || booking?.peopleCount || booking?.numberOfPeople || 0);
};

const normalizeOptionText = (value = "") =>
    value
        .toString()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();

const optionContainerKeys = [
    "options",
    "answers",
    "customFields",
    "customFieldValues",
    "bookingOptions",
    "questionAnswers",
];

const optionAnswerKeys = [
    "value",
    "answer",
    "selectedValue",
    "selectedValues",
    "selectedOption",
    "selectedOptions",
    "selected",
    "choice",
    "choices",
    "optionValue",
    "optionValues",
    "displayValue",
    "values",
    "items",
    "text",
];

const getOptionTextValue = (value) => {
    if (value === false || value === null || value === undefined) return "";
    if (value === true) return "Si";

    if (Array.isArray(value)) {
        return value.map(getOptionTextValue).filter(Boolean).join(", ");
    }

    if (typeof value === "object") {
        for (const key of optionAnswerKeys) {
            const nestedValue = getOptionTextValue(value?.[key]);
            if (nestedValue) return nestedValue;
        }

        for (const key of ["label", "name", "title"]) {
            const nestedValue = getOptionTextValue(value?.[key]);
            if (nestedValue) return nestedValue;
        }

        return "";
    }

    return String(value).trim();
};

const getOptionAnswer = (option) => {
    for (const key of optionAnswerKeys) {
        const value = getOptionTextValue(option?.[key]);
        if (value) return value;
    }

    const labelValue = getOptionTextValue(option?.label);
    const questionValue = getOptionTextValue(option?.name || option?.question || option?.title);

    if (labelValue && normalizeOptionText(labelValue) !== normalizeOptionText(questionValue)) {
        return labelValue;
    }

    return "";
};

const getBookingOptionContainers = (booking) => {
    const containers = [
        ...optionContainerKeys.map((key) => booking?.[key]),
        booking?.customer?.customFields,
        booking?.customerDetails?.customFields,
        booking?.participants?.options,
        booking?.participants?.answers,
    ];

    return containers.flatMap((container) => {
        if (Array.isArray(container)) return container;
        if (!container || typeof container !== "object") return [];

        return Object.entries(container).map(([key, value]) => (
            value && typeof value === "object"
                ? { id: key, ...value }
                : { id: key, value }
        ));
    });
};

const getBookingOptions = (booking) => {
    const options = getBookingOptionContainers(booking);
    if (!Array.isArray(options)) return [];

    const normalizedOptionObjects = options
        .map((option) => {
            const value = getOptionAnswer(option);
            const optionName = getOptionTextValue(option?.name || option?.question || option?.label || option?.title);
            const normalizedName = normalizeOptionText(optionName);
            const normalizedValue = normalizeOptionText(value);
            const isKidsOption = normalizedName.includes("nino") || normalizedName.includes("kid") || normalizedName.includes("adapt");
            const optionKey = getOptionTextValue(option?.id || option?.optionId || option?.customFieldId) || optionName || value;

            if (isKidsOption && (!value || normalizedValue === "false")) return null;

            const label = isKidsOption && value
                ? `Ninos: ${value}`
                : normalizedValue === "false"
                    ? "No"
                : value || optionName;

            if (!label) return null;

            return {
                key: `${optionKey}|${label}`,
                label,
            };
        })
        .filter((option) => option?.label)
        .filter((option) => !normalizeOptionText(option.label).endsWith(": false"));

    const seenOptions = new Set();

    return normalizedOptionObjects.reduce((acc, option) => {
        if (seenOptions.has(option.key)) return acc;

        seenOptions.add(option.key);
        acc.push(option.label);
        return acc;
    }, []);

    const normalizedOptions = options
        .map((option) => {
            const value = getOptionAnswer(option);
            const optionName = getOptionTextValue(option?.name || option?.question || option?.label || option?.title);
            const normalizedName = normalizeOptionText(optionName);
            const isHiddenEmptyKidsOption = (normalizedName.includes("nino") || normalizedName.includes("kid") || normalizedName.includes("adapt")) && !value;
            if (isHiddenEmptyKidsOption) return "";
            if ((normalizedName.includes("nino") || normalizedName.includes("kid") || normalizedName.includes("adapt")) && value) return `Ninos: ${value}`;
            const isKidsOption = normalizedName.includes("nino") || normalizedName.includes("niño") || normalizedName.includes("kid") || normalizedName.includes("adapt");

            if (isKidsOption && value) return `Niños: ${value}`;

            return value || optionName;
        })
        .filter((option) => normalizeOptionText(option) !== "false" && !normalizeOptionText(option).endsWith(": false"))
        .filter(Boolean);

    return [...new Set(normalizedOptions)];
};

const getBookingOptionValueByName = (booking, nameMatcher) => {
    return getBookingOptionContainers(booking)
        .map((option) => {
            const optionName = getOptionTextValue(option?.name || option?.question || option?.label || option?.title || option?.id);
            const value = getOptionAnswer(option);

            return {
                normalizedName: normalizeOptionText(optionName),
                value,
            };
        })
        .find((option) => nameMatcher(option.normalizedName))?.value || "";
};

const getBooleanOptionLabel = (value) => {
    const normalizedValue = normalizeOptionText(value);

    if (["true", "si", "yes", "1"].includes(normalizedValue)) return "Si";
    if (["false", "no", "0"].includes(normalizedValue)) return "No";

    return value;
};

const getBookingKidsValue = (booking, product) => {
    if (isLaGranEstafaProduct(product)) {
        const ageValue = getBookingOptionValueByName(booking, (optionName) => (
            optionName.includes("14") ||
            optionName.includes("mayor") ||
            optionName.includes("edad")
        ));

        if (ageValue) return getBooleanOptionLabel(ageValue);
    }

    const value = getBookingOptionValueByName(booking, (optionName) => (
        optionName.includes("nino") ||
        optionName.includes("kid") ||
        optionName.includes("adapt")
    ));
    const normalizedValue = normalizeOptionText(value);

    if (!value) return "";
    if (["false", "no", "0"].includes(normalizedValue)) return "No";
    return "Si";
};

const getBookingRoomsValue = (booking) => {
    const isRoomsOptionValue = (value) => {
        const normalizedValue = normalizeOptionText(value);

        if (!normalizedValue || ["si", "no", "true", "false", "0", "1"].includes(normalizedValue)) return false;

        return (
            normalizedValue.includes("sala") ||
            normalizedValue.includes("primera vez")
        );
    };

    const optionWithRoomsText = getBookingOptions(booking).find(isRoomsOptionValue);

    if (optionWithRoomsText) return optionWithRoomsText;

    return getBookingOptionContainers(booking)
        .map((option) => {
            const optionName = getOptionTextValue(option?.name || option?.question || option?.label || option?.title || option?.id);
            const value = getOptionAnswer(option);
            const normalizedName = normalizeOptionText(optionName);
            const normalizedValue = normalizeOptionText(value);

            if (isRoomsOptionValue(value)) return value;
            if (isRoomsOptionValue(optionName)) return optionName;
            if ((normalizedName.includes("sala") || normalizedName.includes("room") || normalizedName.includes("juego")) && isRoomsOptionValue(normalizedValue)) return value;

            return "";
        })
        .find(Boolean) || "";
};

const getBookingPhone = (booking) => {
    const customer = booking?.customer || booking?.customerDetails || booking?.participants?.customer;
    const customerPhoneNumbers = Array.isArray(customer?.phoneNumbers) ? customer.phoneNumbers : [];
    const bookingPhoneNumbers = Array.isArray(booking?.phoneNumbers) ? booking.phoneNumbers : [];
    const phoneCandidates = [
        customer?.phone,
        customer?.phoneNumber,
        customer?.mobilePhone,
        customer?.mobile,
        ...customerPhoneNumbers.map((phoneNumber) => phoneNumber?.number || phoneNumber?.phoneNumber || phoneNumber?.value),
        booking?.customerPhone,
        booking?.phone,
        booking?.phoneNumber,
        booking?.mobilePhone,
        ...bookingPhoneNumbers.map((phoneNumber) => phoneNumber?.number || phoneNumber?.phoneNumber || phoneNumber?.value),
    ];

    return phoneCandidates.find(Boolean) || "";
};

const getBookingFinalPrice = (booking) => {
    const priceCandidates = [
        booking?.price?.totalGross?.amount,
        booking?.price?.totalNet?.amount,
        booking?.price?.total?.amount,
        booking?.totalGross?.amount,
        booking?.totalNet?.amount,
        booking?.total?.amount,
        booking?.price?.amount,
        booking?.totalPrice,
        booking?.finalPrice,
        booking?.amount,
        booking?.total,
        booking?.price,
    ];
    const price = priceCandidates.find((value) => (
        value !== null &&
        value !== undefined &&
        value !== "" &&
        typeof value !== "object"
    ));

    return getNumericFieldValue(price);
};

const formatBookingFinalPrice = (booking) => {
    const price = getBookingFinalPrice(booking);

    return price ? formatMoneyFieldValue(price) : "";
};

const formatBookingFinalPriceForCopy = (booking) => {
    const price = getBookingFinalPrice(booking);

    return price ? String(price).replace(/[^\d-]/g, "") : "";
};

const normalizePromoValue = (value) => {
    if (value === false || value === null || value === undefined) return "";
    if (typeof value === "object") return "";

    return String(value).trim();
};

const getPromotionInfoFromObject = (value, depth = 0) => {
    if (!value || typeof value !== "object" || depth > 4) return null;

    if (Array.isArray(value)) {
        return value.map((item) => getPromotionInfoFromObject(item, depth + 1)).find(Boolean) || null;
    }

    const directKeys = [
        "promotionCodeInput",
        "promotionCode",
        "promotionName",
        "appliedPromotionCode",
        "couponCode",
        "promoCode",
    ];

    for (const key of directKeys) {
        const directValue = normalizePromoValue(value?.[key]);
        if (directValue) return { value: directValue, source: key };
    }

    if (depth > 0) {
        const codeValue = normalizePromoValue(value?.code);
        if (codeValue) return { value: codeValue, source: "code" };
    }

    for (const [key, nestedValue] of Object.entries(value)) {
        const normalizedKey = normalizeOptionText(key);
        const looksLikePromoContainer = normalizedKey.includes("promotion") || normalizedKey.includes("promo") || normalizedKey.includes("coupon") || normalizedKey.includes("discount");

        if (looksLikePromoContainer) {
            const nestedCode = getPromotionInfoFromObject(nestedValue, depth + 1);
            if (nestedCode) return nestedCode;
        }
    }

    return null;
};

const getPromotionInfo = (booking) => getPromotionInfoFromObject(booking);

const getMaxCapacity = (product, slot) => {
    const capacityCandidates = [
        slot?.numSeatsAvailable,
        slot?.seatsAvailable,
        slot?.availability?.numSeatsAvailable,
        product?.maxParticipants,
        product?.maxCapacity,
        product?.capacity,
        product?.bookingLimits?.[0]?.max,
        product?.bookingLimits?.[0]?.maxParticipants,
        product?.bookingLimits?.[0]?.maximum,
    ];
    const capacity = capacityCandidates.map(Number).find((value) => Number.isFinite(value) && value > 0);

    return capacity || 12;
};

const getStoredReservaStatuses = () => {
    if (typeof window === "undefined") return {};

    try {
        return JSON.parse(window.localStorage.getItem("gamehouse-reservas-status") || "{}");
    } catch {
        return {};
    }
};

const setStoredReservaStatus = (reservaId, estado) => {
    if (typeof window === "undefined") return;

    const currentStatuses = getStoredReservaStatuses();
    window.localStorage.setItem("gamehouse-reservas-status", JSON.stringify({
        ...currentStatuses,
        [reservaId]: estado,
    }));
};

const getSlotAvailableSeats = (slot) => {
    const seats = [
        slot?.numSeatsAvailable,
        slot?.seatsAvailable,
        slot?.availability?.numSeatsAvailable,
    ].map(Number).find((value) => Number.isFinite(value));

    return seats;
};

const isBlockedSlot = (slot) => {
    if (!slot) return false;

    const availableSeats = getSlotAvailableSeats(slot);
    const status = String(slot?.status || slot?.availabilityStatus || slot?.state || "").toLowerCase();

    return availableSeats === 0 || ["blocked", "unavailable", "closed", "full"].includes(status);
};

const NewBadgeIcon = () => (
    <svg width="25" height="25" viewBox="0 0 25 25" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M22.1395 12.49C22.1395 12.2688 22.0307 12.0743 21.8652 11.9523L21.8687 11.9463L19.5377 10.6005L20.8795 8.27652L20.875 8.27377C20.9173 8.17797 20.9365 8.07356 20.931 7.96898C20.9254 7.8644 20.8954 7.76258 20.8432 7.67177C20.7906 7.5811 20.7173 7.50411 20.6294 7.44704C20.5414 7.38996 20.4413 7.35441 20.337 7.34326V7.33677H17.645V4.65252H17.6395C17.6282 4.54839 17.5926 4.44838 17.5356 4.36057C17.4785 4.27275 17.4016 4.1996 17.311 4.14701C17.2201 4.0946 17.1181 4.06444 17.0132 4.05901C16.9084 4.05357 16.8038 4.07302 16.708 4.11576L16.7047 4.11002L14.3345 5.47851L13.022 3.20501L13.0172 3.20777C12.9554 3.12323 12.8746 3.05442 12.7813 3.00691C12.6879 2.9594 12.5847 2.93451 12.48 2.93427C12.2587 2.93427 12.064 3.04301 11.9422 3.20851L11.9362 3.20501L10.602 5.51601L8.3045 4.18951L8.30175 4.19427C8.20595 4.15196 8.10154 4.13279 7.99696 4.13831C7.89238 4.14383 7.79057 4.17387 7.69975 4.22601C7.60903 4.27864 7.532 4.3519 7.47488 4.43986C7.41776 4.52781 7.38217 4.62799 7.371 4.73227H7.36425V7.40077H4.71125V7.40602C4.60713 7.41728 4.50712 7.45288 4.4193 7.50995C4.33148 7.56701 4.25833 7.64394 4.20575 7.73452C4.15356 7.82542 4.12352 7.92733 4.11804 8.032C4.11257 8.13668 4.13183 8.24117 4.17425 8.33702L4.1685 8.34052L5.48 10.6123L3.1315 11.9683L3.13425 11.973C3.04971 12.0348 2.9809 12.1157 2.93339 12.209C2.88588 12.3023 2.86099 12.4055 2.86075 12.5103C2.86075 12.7315 2.9695 12.9263 3.135 13.048L3.1315 13.054L5.4625 14.3998L4.12075 16.7238L4.12525 16.7263C4.08295 16.8221 4.06378 16.9265 4.06929 17.0311C4.07481 17.1356 4.10485 17.2374 4.157 17.3283C4.20965 17.4189 4.28293 17.4959 4.37088 17.553C4.45883 17.6101 4.55899 17.6456 4.66325 17.6568V17.6635H7.355V20.3475H7.3605C7.3835 20.5515 7.49775 20.7425 7.689 20.853C7.77998 20.9052 7.882 20.9353 7.98676 20.9407C8.09153 20.9461 8.1961 20.9268 8.292 20.8843L8.29525 20.89L10.6655 19.5215L11.978 21.795L11.9827 21.7923C12.0446 21.8768 12.1254 21.9456 12.2187 21.9931C12.3121 22.0406 12.4153 22.0655 12.52 22.0658C12.7412 22.0658 12.936 21.957 13.0577 21.7918L13.0635 21.795L14.3977 19.484L16.6955 20.8105L16.6982 20.8058C16.794 20.8481 16.8985 20.8672 17.003 20.8617C17.1076 20.8562 17.2094 20.8262 17.3002 20.774C17.391 20.7214 17.468 20.6481 17.5251 20.5602C17.5822 20.4722 17.6178 20.372 17.629 20.2678H17.6357V17.5995H20.289V17.5943C20.3931 17.583 20.4931 17.5474 20.5809 17.4903C20.6688 17.4333 20.7419 17.3563 20.7945 17.2658C20.8467 17.1748 20.8768 17.0729 20.8823 16.9682C20.8877 16.8634 20.8685 16.7589 20.826 16.663L20.8317 16.6598L19.5202 14.388L21.8687 13.032L21.866 13.0273C21.9505 12.9654 22.0193 12.8846 22.0669 12.7913C22.1144 12.6979 22.1393 12.5947 22.1395 12.49ZM10.9287 15.3388L8.46725 14.2513L9.5535 16.1325L8.9395 16.487L7.274 13.6028L7.90525 13.238L10.2877 14.2785L9.2415 12.4665L9.85575 12.112L11.5207 14.9963L10.9287 15.3388ZM12.0917 14.6673L10.4265 11.7828L12.4677 10.6045L12.7797 11.145L11.3525 11.9688L11.702 12.5743L13.0987 11.768L13.4107 12.308L12.014 13.1148L12.3935 13.772L13.8207 12.9483L14.1327 13.4888L12.0917 14.6673ZM16.8182 11.9385L15.1687 10.25L15.8105 12.52L15.1577 12.897L12.6665 10.4898L13.354 10.0928L15.0635 11.8848L14.4092 9.48351L14.8892 9.20652L16.6375 10.9763L15.94 8.59976L16.6275 8.20277L17.4712 11.5618L16.8182 11.9385Z" fill="#E11919" />
    </svg>
);

const formatFieldValue = (value) => {
    if (!value) return "-";
    if (typeof value?.toDate === "function") {
        return value.toDate().toLocaleDateString("es-AR");
    }
    if (value instanceof Date) {
        return value.toLocaleDateString("es-AR");
    }

    return String(value);
};

const getNumericFieldValue = (value) => {
    if (value === null || value === undefined || value === "") return 0;
    if (typeof value === "number") return value;

    return Number(String(value).replace(/[^\d.-]/g, "")) || 0;
};

const formatMoneyFieldValue = (value) => {
    const amount = getNumericFieldValue(value);

    if (!amount) return "-";

    return `$${new Intl.NumberFormat("es-AR").format(amount)}`;
};

const getGiftCardPlayers = (giftCard, precios = []) => {
    const storedPlayers = getNumericFieldValue(
        giftCard["cantidad-personas"] ??
        giftCard["cantidad-jugadores"] ??
        giftCard.personas ??
        giftCard.players
    );

    if (storedPlayers) return storedPlayers;

    const amount = getNumericFieldValue(giftCard.monto);
    if (!amount) return 0;

    return precios
        .map((precio) => {
            const cantidad = getNumericFieldValue(precio.cantidad);
            const precioUnitario = getNumericFieldValue(precio.precio);

            return {
                cantidad,
                total: cantidad * precioUnitario,
            };
        })
        .find((precio) => precio.cantidad && precio.total === amount)?.cantidad || 0;
};

const formatGiftCardFieldValue = (giftCard, fieldName, fallbackFieldName, precios) => {
    if (fieldName === "monto") return formatMoneyFieldValue(giftCard.monto ?? giftCard.total ?? giftCard.precio);

    if (fieldName === "cantidad-personas") {
        const players = getGiftCardPlayers(giftCard, precios);
        return players ? `${players} personas` : "-";
    }

    return formatFieldValue(giftCard[fieldName] ?? giftCard[fallbackFieldName]);
};

const getFirebaseErrorMessage = (error, fallbackMessage) => {
    if (error?.code === "permission-denied") return fallbackMessage;

    return error?.message || fallbackMessage;
};

const getAdminGiftCardsFromApi = async (user) => {
    const token = await user.getIdToken();
    const response = await fetch("/api/admin/gift-cards", {
        headers: {
            Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
    });
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data?.error || "No se pudieron cargar las gift cards.");
    }

    return getArrayPayload(data);
};

const getAdminWhatsAppMessages = async (user, cursor = "") => {
    const token = await user.getIdToken();
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    const response = await fetch(`/api/admin/whatsapp-messages${query}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data?.error || "No se pudieron cargar los mensajes.");
    return data;
};

const updateAdminWhatsAppCase = async (user, whatsAppCase, reviewed) => {
    const token = await user.getIdToken();
    const response = await fetch("/api/admin/whatsapp-messages", {
        method: "PATCH",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            bookingNumber: whatsAppCase.bookingNumber || "",
            phone: whatsAppCase.phone || "",
            reviewed,
        }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data?.error || "No se pudo actualizar el mensaje.");
    return data;
};

const deleteAdminWhatsAppCase = async (user, whatsAppCase) => {
    const token = await user.getIdToken();
    const response = await fetch("/api/admin/whatsapp-messages", {
        method: "DELETE",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            bookingNumber: whatsAppCase.bookingNumber || "",
            phone: whatsAppCase.phone || "",
        }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data?.error || "No se pudo eliminar el caso.");
    return data;
};

const formatWhatsAppDate = (value) => {
    const date = new Date(Number(value));
    if (Number.isNaN(date.getTime())) return "Sin fecha";

    return new Intl.DateTimeFormat("es-AR", {
        dateStyle: "short",
        timeStyle: "short",
    }).format(date);
};

const formatWhatsAppBookingStatus = (status) => {
    const normalizedStatus = normalizeOptionText(status).trim();
    if (normalizedStatus.includes("cancel")) return "Cancelada";
    if (normalizedStatus.includes("confirm")) return "Confirmada";
    if (normalizedStatus === "sent" || normalizedStatus.includes("pend")) return "Pendiente";
    if (normalizedStatus === "error") return "Error de envio";
    return status || "Sin identificar";
};

export const AdminComponent = () => {
    const [correo, setCorreo] = useState("");
    const [password, setPassword] = useState("");
    const [user, setUser] = useState(null);
    const [isCheckingAuth, setIsCheckingAuth] = useState(true);
    const [error, setError] = useState("");
    const [isLoading, setIsLoading] = useState(false);

    const [settings, setSettings] = useState("reservas");

    const [giftCards, setGiftCards] = useState([]);
    const [isLoadingGiftCards, setIsLoadingGiftCards] = useState(false);
    const [giftCardsError, setGiftCardsError] = useState("");
    const [deletingGiftCardId, setDeletingGiftCardId] = useState("");

    const [precios, setPrecios] = useState([]);
    const [isLoadingPrecios, setIsLoadingPrecios] = useState(false);
    const [preciosError, setPreciosError] = useState("");
    const [savingPrecioId, setSavingPrecioId] = useState("");
    const [precioSuccess, setPrecioSuccess] = useState("");

    const [whatsAppMessages, setWhatsAppMessages] = useState([]);
    const [hasNewWhatsAppMessages, setHasNewWhatsAppMessages] = useState(false);
    const whatsAppTabOpen = useRef(false);
    const reservasTableRef = useRef(null);
    const [whatsAppCursor, setWhatsAppCursor] = useState("");
    const [hasLoadedWhatsAppMessages, setHasLoadedWhatsAppMessages] = useState(false);
    const [isLoadingWhatsAppMessages, setIsLoadingWhatsAppMessages] = useState(false);
    const [whatsAppMessagesError, setWhatsAppMessagesError] = useState("");
    const [savingWhatsAppMessageId, setSavingWhatsAppMessageId] = useState("");
    const [deletingWhatsAppCaseId, setDeletingWhatsAppCaseId] = useState("");

    const [reservasDate, setReservasDate] = useState(getDateInputValue());
    const [bookeoProducts, setBookeoProducts] = useState([]);
    const [bookeoSlots, setBookeoSlots] = useState([]);
    const [bookeoBookings, setBookeoBookings] = useState([]);
    const [reservaStatuses, setReservaStatuses] = useState({});
    const [whatsAppConfirmationStatuses, setWhatsAppConfirmationStatuses] = useState({});
    const [bookingPhotoStatuses, setBookingPhotoStatuses] = useState({});
    const [showReservasCalendar, setShowReservasCalendar] = useState(false);
    const [reservasVenue, setReservasVenue] = useState("recoleta");
    const [reservasViewMode, setReservasViewMode] = useState("grid");
    const [reservasListOrder, setReservasListOrder] = useState("recent");
    const [reservasSearchQuery, setReservasSearchQuery] = useState("");
    const [isLoadingReservas, setIsLoadingReservas] = useState(false);
    const [reservasError, setReservasError] = useState("");
    const [reservasSyncWarning, setReservasSyncWarning] = useState("");
    const [savingReservaId, setSavingReservaId] = useState("");
    const [activeReservaActionsId, setActiveReservaActionsId] = useState("");
    const [copiedExcelReservaId, setCopiedExcelReservaId] = useState("");
    const [bookeoSyncChangeCount, setBookeoSyncChangeCount] = useState(0);
    const lastBookeoSyncRevisionRef = useRef(null);

    const [access, setAccess] = useState(null);
    const [accessError, setAccessError] = useState('');
    const permissions = access && access.uid === user?.uid ? access.permissions : [];
    const canSeeReservas = permissions.includes('reservas');
    const canSeeWhatsApp = permissions.includes('whatsapp');
    const canSeePopup = permissions.includes('popup');
    const canSeeGiftCards = permissions.includes('gift-cards');
    const canSeePrecios = permissions.includes('precios');
    const canSeeBirthdays = permissions.includes('cumpleanios');
    const canSeeVenueHours = permissions.includes('horarios');
    const canSeeExpenses = permissions.includes('expenses');

    useEffect(() => {
        if (!user) { setAccess(null); return; }
        const controller = new AbortController();
        setAccessError('');
        (async () => {
            const token = await user.getIdToken();
            const response = await fetch('/api/admin/access', { headers: { Authorization: 'Bearer ' + token }, signal: controller.signal, cache: 'no-store' });
            if (!response.ok) throw Error('No se pudieron verificar los permisos. Volv\u00e9 a ingresar.');
            const result = await response.json();
            setAccess({ ...result, uid: user.uid });
            const expense = new URLSearchParams(window.location.search).get('expense');
            setSettings(expense && result.permissions.includes('expenses') ? 'expenses' : result.permissions[0] || '');
        })().catch(error => { if (error.name !== 'AbortError') setAccessError(error.message); });
        return () => controller.abort();
    }, [user]);

    useEffect(() => {
        const unsubscribe = listenAuthState((currentUser) => {
            setUser(currentUser);
            setIsCheckingAuth(false);
        });

        return () => unsubscribe();
    }, []);

    useEffect(() => {
        if (!user) {
            setGiftCards([]);
            setPrecios([]);
            setWhatsAppMessages([]);
            setWhatsAppCursor("");
            setHasLoadedWhatsAppMessages(false);
            setBookeoProducts([]);
            setBookeoSlots([]);
            setBookeoBookings([]);
            setReservaStatuses({});
            setWhatsAppConfirmationStatuses({});
            setGiftCardsError("");
            setPreciosError("");
            setReservasError("");
            setReservasSyncWarning("");
            return;
        }

        let isMounted = true;

        const getGiftCards = async () => {
            try {
                setIsLoadingGiftCards(true);
                setGiftCardsError("");
                const docs = await getAdminGiftCardsFromApi(user);

                if (isMounted) {
                    setGiftCards(docs);
                }
            } catch (error) {
                if (isMounted) setGiftCardsError(error.message || "No se pudieron cargar las gift cards.");
            } finally {
                if (isMounted) {
                    setIsLoadingGiftCards(false);
                }
            }
        };

        if (canSeeGiftCards) getGiftCards();
        else {
            setGiftCards([]);
            setGiftCardsError("");
            setIsLoadingGiftCards(false);
        }

        if (!canSeePrecios) {
            setPrecios([]);
            setPreciosError("");
            setIsLoadingPrecios(false);
            return () => {
                isMounted = false;
            };
        }

        const getPrecios = async () => {
            try {
                setIsLoadingPrecios(true);
                setPreciosError("");
                const token = await user.getIdToken();
                const response = await fetch('/api/admin/prices', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
                const data = await response.json();
                if (!response.ok) throw new Error(data?.error || 'No se pudieron cargar los precios.');
                const docs = data.items;

                if (isMounted) {
                    setPrecios(docs.map((doc) => ({
                        ...doc,
                        precio: doc.precio ?? "",
                    })));
                }
            } catch (firebaseError) {
                if (isMounted) {
                    setPreciosError(getFirebaseErrorMessage(firebaseError, "No tenes permisos para ver los precios."));
                }
            } finally {
                if (isMounted) {
                    setIsLoadingPrecios(false);
                }
            }
        };

        getPrecios();

        return () => {
            isMounted = false;
        };
    }, [canSeeGiftCards, canSeePrecios, user]);

    useEffect(() => {
        whatsAppTabOpen.current = settings === "whatsapp";
        if (settings === "whatsapp" || !user) setHasNewWhatsAppMessages(false);
    }, [canSeeReservas, settings, user]);

    useEffect(() => {
        if (!user || !canSeeWhatsApp) return;
        const knownMessageIds = new Set();
        let initialized = false;
        setHasNewWhatsAppMessages(false);
        let disposed = false;
        let controller;
        let retry;
        const connect = async () => {
            clearTimeout(retry);
            if (disposed || document.hidden) return;
            controller?.abort();
            const request = new AbortController();
            controller = request;
            setIsLoadingWhatsAppMessages(true);
            try {
                const token = await user.getIdToken();
                if (request.signal.aborted) return;
                const response = await fetch("/api/admin/whatsapp-messages?stream=1", {
                    headers: { Authorization: `Bearer ${token}` },
                    signal: request.signal,
                    cache: "no-store",
                });
                if (!response.ok || !response.body) throw new Error("No se pudieron cargar los mensajes.");
                const reader = response.body.getReader();
                const decoder = new TextDecoder();
                let buffer = "";
                while (!request.signal.aborted) {
                    const { value, done } = await reader.read();
                    if (done) break;
                    buffer += decoder.decode(value, { stream: true });
                    const lines = buffer.split("\n");
                    buffer = lines.pop();
                    for (const line of lines) {
                        if (!line.trim() || request.signal.aborted) continue;
                        const data = JSON.parse(line);
                        if (data.error) throw new Error(data.error);
                        if (!data.items) continue;
                        const hasIncoming = initialized && data.items.some((message) => !knownMessageIds.has(message.id));
                        data.items.forEach((message) => knownMessageIds.add(message.id));
                        initialized = true;
                        if (hasIncoming && !whatsAppTabOpen.current) setHasNewWhatsAppMessages(true);
                        setWhatsAppMessages((current) => {
                            const messages = new Map(current.map((message) => [message.id, message]));
                            data.items.forEach((message) => messages.set(message.id, message));
                            return [...messages.values()].sort((left, right) => right.receivedAt - left.receivedAt);
                        });
                        // Restart pagination at the live window so reconnects cannot skip older messages.
                        if (Object.hasOwn(data, "nextCursor")) {
                            setWhatsAppCursor(data.nextCursor || "");
                        }
                        setHasLoadedWhatsAppMessages(true);
                        setIsLoadingWhatsAppMessages(false);
                        setWhatsAppMessagesError("");
                    }
                }
            } catch (error) {
                if (!request.signal.aborted && !disposed) setWhatsAppMessagesError(error.message);
            } finally {
                if (!request.signal.aborted && !disposed) {
                    setIsLoadingWhatsAppMessages(false);
                    retry = setTimeout(connect, 5000);
                }
            }
        };
        const visibilityChanged = () => {
            clearTimeout(retry);
            controller?.abort();
            if (!document.hidden) connect();
        };
        connect();
        document.addEventListener("visibilitychange", visibilityChanged);
        return () => {
            disposed = true;
            clearTimeout(retry);
            controller?.abort();
            document.removeEventListener("visibilitychange", visibilityChanged);
        };
    }, [canSeeWhatsApp, user]);

    useEffect(() => {
        if (!user || !canSeeReservas) return;

        const controller = new AbortController();

        const getBookeoProducts = async () => {
            try {
                setReservasError("");
                const response = await fetch("/api/bookeo?action=products&itemsPerPage=100", {
                    signal: controller.signal,
                    cache: "no-store",
                });
                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data?.error || "No se pudieron cargar las salas de Bookeo.");
                }

                setBookeoProducts(getArrayPayload(data));
            } catch (firebaseError) {
                if (firebaseError.name !== "AbortError") {
                    setReservasError(firebaseError.message || "No se pudieron cargar las salas.");
                }
            }
        };

        getBookeoProducts();

        return () => controller.abort();
    }, [canSeeReservas, user]);

    useEffect(() => {
        if (!user || !canSeeReservas) return;

        const { startTime, endTime } = getFirestoreReservaStatusRange(reservasDate);
        const unsubscribe = listenBookingStatuses(
            user, { startTime, endTime },
            (statusDocs) => {
                const storedStatuses = getStoredReservaStatuses();

                setReservaStatuses(statusDocs.reduce((acc, statusDoc) => {
                    acc[statusDoc.id] = statusDoc.estado || "pendiente";
                    return acc;
                }, storedStatuses));
                setReservasSyncWarning("");
            },
            (firebaseError) => {
                setReservaStatuses(getStoredReservaStatuses());
                setReservasSyncWarning(getFirebaseErrorMessage(
                    firebaseError,
                    "No se pudieron sincronizar los estados entre dispositivos. Se reintentará automáticamente."
                ));
            }
        );

        return () => unsubscribe();
    }, [canSeeReservas, reservasDate, user]);

    useEffect(() => {
        if (!user || !canSeeReservas || settings !== "reservas") return;

        let isMounted = true;
        const controller = new AbortController();
        let reconnectTimer = null;

        const connectBookeoSync = async () => {
            try {
                const token = await user.getIdToken();
                const response = await fetch("/api/admin/bookeo-sync", {
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal,
                    cache: "no-store",
                });
                if (!response.ok || !response.body) throw new Error("No se pudo abrir la sincronizacion de Bookeo.");

                const reader = response.body.getReader();
                const decoder = new TextDecoder();
                let buffer = "";

                while (isMounted) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    buffer += decoder.decode(value, { stream: true });
                    const events = buffer.split("\n\n");
                    buffer = events.pop() || "";

                    events.forEach((event) => {
                        const dataLine = event.split("\n").find((line) => line.startsWith("data: "));
                        if (!dataLine) return;

                        const { revision } = JSON.parse(dataLine.slice(6));
                        const normalizedRevision = Number(revision || 0);
                        if (lastBookeoSyncRevisionRef.current === null) {
                            lastBookeoSyncRevisionRef.current = normalizedRevision;
                        } else if (normalizedRevision !== lastBookeoSyncRevisionRef.current) {
                            lastBookeoSyncRevisionRef.current = normalizedRevision;
                            setBookeoSyncChangeCount((count) => count + 1);
                        }
                    });
                }

                if (isMounted) reconnectTimer = window.setTimeout(connectBookeoSync, 3_000);
            } catch (syncError) {
                if (isMounted && syncError.name !== "AbortError") {
                    console.warn("Se interrumpio la sincronizacion de Bookeo; se reconectara.", syncError);
                    reconnectTimer = window.setTimeout(connectBookeoSync, 3_000);
                }
            }
        };

        connectBookeoSync();

        return () => {
            isMounted = false;
            controller.abort();
            if (reconnectTimer) window.clearTimeout(reconnectTimer);
        };
    }, [canSeeReservas, settings, user]);

    useEffect(() => {
        if (!user || !canSeeWhatsApp || settings !== "reservas" || !reservasDate) return;

        let isMounted = true;
        const controller = new AbortController();
        let reconnectTimer;
        let reconnectDelay = 3_000;
        const loadConfirmationStatuses = async () => {
            let reader;
            try {
                const token = await user.getIdToken();
                const { startTime, endTime } = getDayRange(reservasDate);
                const params = new URLSearchParams({ startTime, endTime, stream: "true" });
                const response = await fetch(`/api/admin/whatsapp-confirmations?${params.toString()}`, {
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal,
                    cache: "no-store",
                });
                if (!response.ok || !response.body) throw new Error("No se pudieron cargar los estados de WhatsApp.");
                reader = response.body.getReader();
                const decoder = new TextDecoder();
                let buffer = "";
                while (isMounted) {
                    const { done, value } = await reader.read();
                    if (done || !isMounted) break;
                    buffer += decoder.decode(value, { stream: true });
                    const events = buffer.split("\n\n");
                    buffer = events.pop() || "";
                    events.forEach((event) => {
                        const dataLine = event.split("\n").find((line) => line.startsWith("data: "));
                        if (!dataLine) return;
                        const data = JSON.parse(dataLine.slice(6));
                        reconnectDelay = 3_000;
                        setWhatsAppConfirmationStatuses((data.items || []).reduce((acc, item) => {
                            if (item.bookingNumber) acc[String(item.bookingNumber)] = item;
                            return acc;
                        }, {}));
                    });
                }
            } catch (statusError) {
                if (isMounted && statusError.name !== "AbortError") {
                    console.error("No se pudieron cargar los estados de WhatsApp.", statusError);
                }
            } finally {
                await reader?.cancel().catch(() => {});
                if (isMounted) {
                    reconnectTimer = window.setTimeout(loadConfirmationStatuses, reconnectDelay);
                    reconnectDelay = Math.min(reconnectDelay * 2, 60_000);
                }
            }
        };

        setWhatsAppConfirmationStatuses({});
        loadConfirmationStatuses();
        return () => {
            isMounted = false;
            controller.abort();
            window.clearTimeout(reconnectTimer);
        };
    }, [canSeeWhatsApp, reservasDate, settings, user]);

    useEffect(() => {
        if (!user || !canSeeWhatsApp || settings !== "reservas" || !reservasDate) return;

        let isMounted = true;
        const controller = new AbortController();
        let reconnectTimer;
        let reconnectDelay = 3_000;
        const loadConfirmationStatuses = async () => {
            let reader;
            try {
                const token = await user.getIdToken();
                const { startTime, endTime } = getDayRange(reservasDate);
                const params = new URLSearchParams({ startTime, endTime, stream: "true", kind: "photos" });
                const response = await fetch(`/api/admin/whatsapp-confirmations?${params.toString()}`, {
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal,
                    cache: "no-store",
                });
                if (!response.ok || !response.body) throw new Error("No se pudieron cargar los estados de WhatsApp.");
                reader = response.body.getReader();
                const decoder = new TextDecoder();
                let buffer = "";
                while (isMounted) {
                    const { done, value } = await reader.read();
                    if (done || !isMounted) break;
                    buffer += decoder.decode(value, { stream: true });
                    const events = buffer.split("\n\n");
                    buffer = events.pop() || "";
                    events.forEach((event) => {
                        const dataLine = event.split("\n").find((line) => line.startsWith("data: "));
                        if (!dataLine) return;
                        const data = JSON.parse(dataLine.slice(6));
                        reconnectDelay = 3_000;
                        setBookingPhotoStatuses((data.items || []).reduce((acc, item) => {
                            if (item.bookingNumber) acc[String(item.bookingNumber)] = item;
                            return acc;
                        }, {}));
                    });
                }
            } catch (statusError) {
                if (isMounted && statusError.name !== "AbortError") {
                    console.error("No se pudieron cargar los estados de WhatsApp.", statusError);
                }
            } finally {
                await reader?.cancel().catch(() => {});
                if (isMounted) {
                    reconnectTimer = window.setTimeout(loadConfirmationStatuses, reconnectDelay);
                    reconnectDelay = Math.min(reconnectDelay * 2, 60_000);
                }
            }
        };

        setBookingPhotoStatuses({});
        loadConfirmationStatuses();
        return () => {
            isMounted = false;
            controller.abort();
            window.clearTimeout(reconnectTimer);
        };
    }, [canSeeWhatsApp, reservasDate, settings, user]);

    const reservasProducts = useMemo(() => (
        bookeoProducts
            .filter((product) => product?.shownToCustomers !== false)
            .filter((product) => product?.apiBookingsAllowed !== false)
            .sort((a, b) => (a.name || "").localeCompare(b.name || ""))
    ), [bookeoProducts]);

    const reservasProductSections = useMemo(() => {
        const palermoProducts = reservasProducts.filter(isPalermoProduct);
        const recoletaProducts = reservasProducts
            .filter((product) => !isPalermoProduct(product))
            .sort((a, b) => {
                const orderDifference = getRecoletaRoomOrder(a) - getRecoletaRoomOrder(b);
                if (orderDifference !== 0) return orderDifference;

                return (a.name || "").localeCompare(b.name || "");
            });

        return [
            {
                key: "recoleta",
                title: "Recoleta",
                products: recoletaProducts,
            },
            {
                key: "palermo",
                title: "Palermo",
                products: palermoProducts,
            },
        ].filter((section) => section.products.length > 0);
    }, [reservasProducts]);

    useEffect(() => {
        if (!reservasProductSections.length) return;
        if (reservasProductSections.some((section) => section.key === reservasVenue)) return;

        setReservasVenue(reservasProductSections[0].key);
    }, [reservasProductSections, reservasVenue]);

    const activeReservasSection = useMemo(() => (
        reservasProductSections.find((section) => section.key === reservasVenue) ||
        reservasProductSections[0] ||
        { key: reservasVenue, title: "Sede", products: [] }
    ), [reservasProductSections, reservasVenue]);

    const activeReservasProductIds = useMemo(() => (
        new Set(activeReservasSection.products.map(getProductId).filter(Boolean))
    ), [activeReservasSection]);

    const reservasProductById = useMemo(() => (
        reservasProducts.reduce((acc, product) => {
            const productId = getProductId(product);
            if (productId) acc[productId] = product;
            return acc;
        }, {})
    ), [reservasProducts]);

    const productIdsToFetchKey = useMemo(() => (
        reservasProducts.map(getProductId).filter(Boolean).join("|")
    ), [reservasProducts]);

    useEffect(() => {
        if (!user || !canSeeReservas || !productIdsToFetchKey || !reservasDate) return;

        let isMounted = true;
        const controllers = new Set();
        const productIds = productIdsToFetchKey.split("|");
        const { startTime, endTime } = getDayRange(reservasDate);

        const getReservas = async ({ silent = false } = {}) => {
            const controller = new AbortController();
            controllers.add(controller);

            try {
                if (!silent) setIsLoadingReservas(true);
                setReservasError("");

                const slotsParams = new URLSearchParams({
                    action: "slots",
                    mode: "backend",
                    startTime,
                    endTime,
                    itemsPerPage: "300",
                });
                const bookingsParams = new URLSearchParams({
                    action: "bookings",
                    startTime,
                    endTime,
                    includeCanceled: "true",
                    expandCustomer: "true",
                    expandParticipants: "true",
                    itemsPerPage: "100",
                });

                const token = await user.getIdToken();
                const [slotsData, bookingsData] = await Promise.all([
                    fetchAllAdminBookeoPages(slotsParams, token, controller.signal),
                    fetchAllAdminBookeoPages(bookingsParams, token, controller.signal),
                ]);

                if (!isMounted) return;

                setBookeoSlots(slotsData.filter((slot) => productIds.includes(slot?.productId)));
                setBookeoBookings(bookingsData.filter((booking) => productIds.includes(getBookingProductId(booking))));
            } catch (firebaseError) {
                if (isMounted && firebaseError.name !== "AbortError") {
                    if (silent) return;

                    setReservasError(firebaseError.message || "No se pudieron cargar las reservas.");
                }
            } finally {
                controllers.delete(controller);
                if (isMounted) setIsLoadingReservas(false);
            }
        };

        // Los webhooks invalidan la cache; no se consulta Bookeo periodicamente.
        getReservas();

        return () => {
            isMounted = false;
            controllers.forEach((controller) => controller.abort());
        };
    }, [canSeeReservas, bookeoSyncChangeCount, productIdsToFetchKey, reservasDate, user]);

    const reservasByCell = useMemo(() => {
        return bookeoBookings.reduce((acc, booking) => {
            const cellKey = getBookingCellKey(booking);
            if (!cellKey) return acc;

            if (shouldPreferBookingForCell(acc[cellKey], booking)) {
                acc[cellKey] = booking;
            }

            return acc;
        }, {});
    }, [bookeoBookings]);

    const visibleBookeoBookings = useMemo(() => Object.values(reservasByCell), [reservasByCell]);

    const recoveredReservasByCell = useMemo(() => {
        const canceledBookingsByCell = bookeoBookings.reduce((acc, booking) => {
            if (!isBookingCanceled(booking)) return acc;

            const cellKey = getBookingCellKey(booking);
            if (!cellKey) return acc;

            acc[cellKey] = [...(acc[cellKey] || []), booking];
            return acc;
        }, {});

        return Object.entries(reservasByCell).reduce((acc, [cellKey, booking]) => {
            if (isBookingCanceled(booking)) return acc;

            const bookingCreatedAt = getBookingCreatedTimestamp(booking);
            const hadCanceledBooking = (canceledBookingsByCell[cellKey] || []).some((canceledBooking) => {
                const canceledCreatedAt = getBookingCreatedTimestamp(canceledBooking);

                return !bookingCreatedAt || !canceledCreatedAt || canceledCreatedAt <= bookingCreatedAt;
            });

            if (hadCanceledBooking) acc[cellKey] = true;
            return acc;
        }, {});
    }, [bookeoBookings, reservasByCell]);

    const reservasCountByCustomer = useMemo(() => {
        return visibleBookeoBookings.reduce((acc, booking) => {
            const customerIdentity = getCustomerIdentity(booking);
            if (!customerIdentity) return acc;

            acc[customerIdentity] = (acc[customerIdentity] || 0) + 1;
            return acc;
        }, {});
    }, [visibleBookeoBookings]);

    const getReservasCountForCustomer = (booking) => {
        const customerIdentity = getCustomerIdentity(booking);
        return customerIdentity ? reservasCountByCustomer[customerIdentity] || 0 : 0;
    };

    const reservasItemsByProduct = useMemo(() => {
        const itemsByProduct = {};

        bookeoSlots.forEach((slot) => {
            const productId = slot?.productId;
            const timeKey = getSlotTimeKey(slot?.startTime);
            if (!productId || !timeKey) return;

            const cellKey = `${productId}-${timeKey}`;
            itemsByProduct[productId] = [
                ...(itemsByProduct[productId] || []),
                {
                    key: cellKey,
                    timeKey,
                    slot,
                    booking: reservasByCell[cellKey] || null,
                },
            ];
        });

        visibleBookeoBookings.forEach((booking) => {
            const productId = getBookingProductId(booking);
            const timeKey = getSlotTimeKey(getBookingStartTime(booking));
            if (!productId || !timeKey) return;

            const cellKey = `${productId}-${timeKey}`;
            const alreadyHasSlot = itemsByProduct[productId]?.some((item) => item.key === cellKey);
            if (alreadyHasSlot) return;

            itemsByProduct[productId] = [
                ...(itemsByProduct[productId] || []),
                {
                    key: cellKey,
                    timeKey,
                    slot: null,
                    booking,
                },
            ];
        });

        Object.keys(itemsByProduct).forEach((productId) => {
            itemsByProduct[productId].sort((a, b) => compareSlotTimes(a.slot?.startTime || getBookingStartTime(a.booking), b.slot?.startTime || getBookingStartTime(b.booking)));
        });

        return itemsByProduct;
    }, [bookeoSlots, reservasByCell, visibleBookeoBookings]);

    const activeReservasProductOrderById = useMemo(() => (
        activeReservasSection.products.reduce((acc, product, index) => {
            const productId = getProductId(product);
            if (productId) acc[productId] = index;
            return acc;
        }, {})
    ), [activeReservasSection]);

    const activeReservasBookings = useMemo(() => (
        visibleBookeoBookings
            .filter((booking) => activeReservasProductIds.has(getBookingProductId(booking)))
    ), [activeReservasProductIds, visibleBookeoBookings]);

    const isExcelEventBooking = (booking) => normalizeOptionText(getCustomerName(booking)).includes("ev#");

    const normalizedReservasSearchQuery = useMemo(() => (
        normalizeOptionText(reservasSearchQuery).trim()
    ), [reservasSearchQuery]);

    const getReservasSearchText = (booking, product, item) => {
        if (!booking) {
            return normalizeOptionText([
                product?.name,
                product?.productCode,
                item?.timeKey,
                formatSlotTimeLabel(item?.slot?.startTime || getBookingStartTime(booking)),
                item?.slot && isBlockedSlot(item.slot) ? "bloq bloqueado" : "libre",
            ].filter(Boolean).join(" "));
        }

        const reservaId = getBookingKey(booking);
        const estado = getEffectiveReservaEstado(reservaStatuses, reservaId, booking);
        const promotionInfo = getPromotionInfo(booking);

        return normalizeOptionText([
            reservaId,
            estado,
            estado === "confirmado" ? "ok" : "",
            estado === "cancelado" ? "cancel" : "stand",
            isExcelEventBooking(booking) ? "ev evento" : "",
            getCustomerName(booking),
            getBookingPhone(booking),
            promotionInfo?.value,
            getBookingKidsValue(booking, product),
            getBookingRoomsValue(booking),
            getParticipantsCount(booking),
            formatBookingFinalPrice(booking),
            getSlotTimeKey(getBookingStartTime(booking)),
            formatSlotTimeLabel(getBookingStartTime(booking)),
            product?.name,
            product?.productCode,
            ...getBookingOptions(booking),
        ].filter(Boolean).join(" "));
    };

    const doesReservasItemMatchSearch = (product, item) => {
        if (!normalizedReservasSearchQuery) return true;

        return getReservasSearchText(item?.booking, product, item).includes(normalizedReservasSearchQuery);
    };

    const filteredReservasItemsByProduct = activeReservasSection.products.reduce((acc, product) => {
            const productId = getProductId(product);
            const productItems = reservasItemsByProduct[productId] || [];

            acc[productId] = productItems.filter((item) => doesReservasItemMatchSearch(product, item));
            return acc;
        }, {});

    const filteredActiveReservasBookings = (
        activeReservasBookings.filter((booking) => {
            const product = reservasProductById[getBookingProductId(booking)];
            return doesReservasItemMatchSearch(product, { booking, timeKey: getSlotTimeKey(getBookingStartTime(booking)) });
        })
    );

    const hasFilteredReservasItems = useMemo(() => (
        activeReservasSection.products.some((product) => (
            (filteredReservasItemsByProduct[getProductId(product)] || []).length > 0
        ))
    ), [activeReservasSection, filteredReservasItemsByProduct]);

    const filteredReservasGridRows = useMemo(() => {
        const hourMap = new Map();

        activeReservasSection.products.forEach((product) => {
            const productId = getProductId(product);
            const productItems = filteredReservasItemsByProduct[productId] || [];

            productItems.forEach((item) => {
                const hourKey = item.timeKey.split(":")[0];
                const hourItems = hourMap.get(hourKey) || {};
                const currentProductItems = hourItems[productId] || [];

                hourMap.set(hourKey, {
                    ...hourItems,
                    [productId]: [...currentProductItems, item],
                });
            });
        });

        return [...hourMap.entries()]
            .sort(([hourA], [hourB]) => {
                const hourNumberA = Number(hourA);
                const hourNumberB = Number(hourB);
                const adjustedHourA = hourNumberA < RESERVAS_BUSINESS_DAY_START_HOUR ? hourNumberA + 24 : hourNumberA;
                const adjustedHourB = hourNumberB < RESERVAS_BUSINESS_DAY_START_HOUR ? hourNumberB + 24 : hourNumberB;

                return adjustedHourA - adjustedHourB;
            })
            .map(([hourKey, itemsByProduct]) => ({
                hourKey,
                itemsByProduct,
            }));
    }, [activeReservasSection, filteredReservasItemsByProduct]);

    const visibleReservasBookings = useMemo(() => {
        const sortedBookings = [...filteredActiveReservasBookings];

        if (reservasListOrder === "room") {
            return sortedBookings.sort((a, b) => {
                const roomDifference = (activeReservasProductOrderById[getBookingProductId(a)] ?? 999) - (activeReservasProductOrderById[getBookingProductId(b)] ?? 999);
                if (roomDifference !== 0) return roomDifference;

                return compareSlotTimes(getBookingStartTime(a), getBookingStartTime(b));
            });
        }

        return sortedBookings.sort((a, b) => getBookingCreatedTimestamp(b) - getBookingCreatedTimestamp(a));
    }, [filteredActiveReservasBookings, activeReservasProductOrderById, reservasListOrder]);

    const reservasSummary = useMemo(() => {
        const summary = activeReservasBookings.reduce((acc, booking) => {
            const reservaId = getBookingKey(booking);
            const estado = getEffectiveReservaEstado(reservaStatuses, reservaId, booking);
            if (estado === "confirmado") acc.confirmadas += 1;
            if (estado !== "cancelado" && recoveredReservasByCell[getBookingCellKey(booking)]) acc.recuperadas += 1;
            return acc;
        }, { confirmadas: 0, recuperadas: 0 });
        const canceladas = bookeoBookings.filter((booking) => (
            activeReservasProductIds.has(getBookingProductId(booking)) &&
            getEffectiveReservaEstado(reservaStatuses, getBookingKey(booking), booking) === "cancelado"
        )).length;
        const total = activeReservasBookings.filter((booking) => (
            getEffectiveReservaEstado(reservaStatuses, getBookingKey(booking), booking) !== "cancelado"
        )).length;

        return {
            total,
            confirmadas: summary.confirmadas,
            canceladas,
            recuperadas: summary.recuperadas,
            pendientes: total - summary.confirmadas,
        };
    }, [activeReservasBookings, activeReservasProductIds, bookeoBookings, recoveredReservasByCell, reservaStatuses]);

    const whatsAppCases = useMemo(() => {
        const cases = new Map();
        whatsAppMessages.forEach((message) => {
            const caseId = message.bookingNumber
                ? `booking-${message.bookingNumber}`
                : `phone-${message.phone || message.id}`;
            const currentCase = cases.get(caseId);
            if (!currentCase) {
                cases.set(caseId, { ...message, caseId, messages: [message] });
                return;
            }

            currentCase.messages.push(message);
            if (Number(message.receivedAt || 0) > Number(currentCase.receivedAt || 0)) {
                Object.assign(currentCase, { ...message, caseId, messages: currentCase.messages });
            }
        });

        return [...cases.values()].map((whatsAppCase) => ({
            ...whatsAppCase,
            reviewed: whatsAppCase.messages.every((message) => message.reviewed),
            messages: whatsAppCase.messages.sort(
                (a, b) => Number(a.receivedAt || 0) - Number(b.receivedAt || 0),
            ),
        }));
    }, [whatsAppMessages]);

    const handleSubmit = async (e) => {
        e.preventDefault();

        try {
            setIsLoading(true);
            setError("");
            await loginWithEmail(correo.trim(), password);
        } catch (firebaseError) {
            setError(getFirebaseErrorMessage(firebaseError, "No se pudo iniciar sesion."));
        } finally {
            setIsLoading(false);
        }
    };

    const loadMoreWhatsAppMessages = async () => {
        if (!user || !whatsAppCursor || isLoadingWhatsAppMessages) return;

        try {
            setIsLoadingWhatsAppMessages(true);
            setWhatsAppMessagesError("");
            const data = await getAdminWhatsAppMessages(user, whatsAppCursor);
            setWhatsAppMessages((currentMessages) => {
                const messages = new Map(currentMessages.map((message) => [message.id, message]));
                (data.items || []).forEach((message) => { if (!messages.has(message.id)) messages.set(message.id, message); });
                return [...messages.values()].sort((left, right) => right.receivedAt - left.receivedAt);
            });
            setWhatsAppCursor(data.nextCursor || "");
        } catch (loadError) {
            setWhatsAppMessagesError(loadError.message);
        } finally {
            setIsLoadingWhatsAppMessages(false);
        }
    };

    const toggleWhatsAppCaseReviewed = async (whatsAppCase) => {
        const reviewed = !whatsAppCase.reviewed;
        const ids = whatsAppCase.messages.map((message) => message.id);
        try {
            setSavingWhatsAppMessageId(whatsAppCase.caseId);
            setWhatsAppMessagesError("");
            await updateAdminWhatsAppCase(user, whatsAppCase, reviewed);
            setWhatsAppMessages((currentMessages) => currentMessages.map((currentMessage) => (
                ids.includes(currentMessage.id) ? { ...currentMessage, reviewed } : currentMessage
            )));
        } catch (updateError) {
            setWhatsAppMessagesError(updateError.message);
        } finally {
            setSavingWhatsAppMessageId("");
        }
    };

    const deleteWhatsAppCase = async (whatsAppCase) => {
        const shouldDelete = window.confirm("¿Eliminar este caso y todos sus mensajes? Esta accion no se puede deshacer.");
        if (!shouldDelete) return;

        const ids = whatsAppCase.messages.map((message) => message.id);
        try {
            setDeletingWhatsAppCaseId(whatsAppCase.caseId);
            setWhatsAppMessagesError("");
            await deleteAdminWhatsAppCase(user, whatsAppCase);
            setWhatsAppMessages((currentMessages) => (
                currentMessages.filter((message) => !ids.includes(message.id))
            ));
        } catch (deleteError) {
            setWhatsAppMessagesError(deleteError.message);
        } finally {
            setDeletingWhatsAppCaseId("");
        }
    };

    const updatePrecioField = (precioId, fieldName, value) => {
        setPrecios((currentPrecios) => currentPrecios.map((precio) => {
            if (precio.id !== precioId) return precio;

            return {
                ...precio,
                [fieldName]: value,
            };
        }));
    };

    const deleteGiftCard = async (giftCard) => {
        const code = formatFieldValue(giftCard["codigo-gift-card"]);
        const shouldDelete = window.confirm(`Seguro que queres eliminar la gift card ${code}?`);

        if (!shouldDelete) return;

        try {
            setDeletingGiftCardId(giftCard.id);
            setGiftCardsError("");

            const token = await user.getIdToken();
            const response = await fetch('/api/admin/gift-cards', {
                method: 'DELETE', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: giftCard.id }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'No se pudo eliminar la gift card.');

            setGiftCards((currentGiftCards) => (
                currentGiftCards.filter((currentGiftCard) => currentGiftCard.id !== giftCard.id)
            ));
        } catch (firebaseError) {
            setGiftCardsError(getFirebaseErrorMessage(firebaseError, "No tenes permisos para eliminar esta gift card."));
        } finally {
            setDeletingGiftCardId("");
        }
    };

    const savePrecio = async (precio) => {
        const precioNumerico = Number(precio.precio);

        if (!Number.isFinite(precioNumerico) || precioNumerico <= 0) {
            setPreciosError("El precio tiene que ser un numero mayor a 0.");
            return;
        }

        try {
            setSavingPrecioId(precio.id);
            setPreciosError("");
            setPrecioSuccess("");

            const token = await user.getIdToken();
            const response = await fetch('/api/admin/prices', {
                method: 'PUT',
                headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: precio.id, precio: precioNumerico }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data?.error || 'No se pudo guardar el precio.');

            setPrecios((currentPrecios) => currentPrecios.map((currentPrecio) => {
                if (currentPrecio.id !== precio.id) return currentPrecio;

                return {
                    ...currentPrecio,
                    precio: precioNumerico,
                };
            }));
            setPrecioSuccess("Precio guardado correctamente.");
        } catch (firebaseError) {
            setPreciosError(getFirebaseErrorMessage(firebaseError, "No tenes permisos para guardar este precio."));
        } finally {
            setSavingPrecioId("");
        }
    };

    const getReservaEstado = (reservaId, booking) => {
        return getEffectiveReservaEstado(reservaStatuses, reservaId, booking);
    };

    const openReservaActions = (booking) => {
        const reservaId = getBookingKey(booking);
        if (!reservaId || savingReservaId === reservaId) return;

        setActiveReservaActionsId((currentId) => currentId === reservaId ? "" : reservaId);
    };

    const setReservaStatus = async (booking, nextEstado) => {
        const reservaId = getBookingKey(booking);
        if (!reservaId) return;
        if (getReservaEstado(reservaId, booking) === nextEstado) return;
        if (isBookingCanceled(booking) && nextEstado !== "cancelado") {
            setReservasError("Esta reserva ya esta cancelada en Bookeo y no se puede reactivar desde el admin.");
            setActiveReservaActionsId("");
            return;
        }

        let bookeoCancellationCompleted = isBookingCanceled(booking) || nextEstado !== "cancelado";

        try {
            setSavingReservaId(reservaId);
            setReservasError("");

            if (nextEstado === "cancelado" && !isBookingCanceled(booking)) {
                const bookingNumber = booking?.bookingNumber || booking?.id || booking?.bookingId;

                if (!bookingNumber) {
                    throw new Error("No se encontro el numero de reserva para cancelar en Bookeo.");
                }

                const cancelParams = new URLSearchParams({
                    action: "booking",
                    bookingNumber: String(bookingNumber),
                    notifyUsers: "true",
                    notifyCustomer: "true",
                    trackInCustomerHistory: "true",
                    reason: "Cancelada desde el panel admin",
                });
                const token = await user.getIdToken();
                const response = await fetch(`/api/bookeo?${cancelParams.toString()}`, {
                    method: "DELETE",
                    headers: { Authorization: `Bearer ${token}` },
                    cache: "no-store",
                });
                const responseText = await response.text();
                const data = responseText ? JSON.parse(responseText) : null;

                if (!response.ok) {
                    throw new Error(data?.details?.message || data?.message || data?.error || "Bookeo no permitio cancelar la reserva.");
                }

                bookeoCancellationCompleted = true;
                setBookeoBookings((currentBookings) => currentBookings.map((currentBooking) => (
                    getBookingKey(currentBooking) === reservaId
                        ? { ...currentBooking, canceled: true, status: "canceled" }
                        : currentBooking
                )));
            }

            const token = await user.getIdToken();
            const response = await fetch("/api/admin/booking-status", {
                method: "PUT",
                headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                cache: "no-store",
                body: JSON.stringify({
                    id: reservaId,
                    estado: nextEstado,
                    bookingNumber: booking?.bookingNumber || "",
                    productId: getBookingProductId(booking) || "",
                    startTime: getBookingStartTime(booking) || "",
                }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data?.error || "No se pudo guardar el estado de la reserva.");

            setStoredReservaStatus(reservaId, nextEstado);
            setReservaStatuses((currentStatuses) => ({
                ...currentStatuses,
                [reservaId]: nextEstado,
            }));
        } catch (firebaseError) {
            if (!bookeoCancellationCompleted) {
                setReservasError(firebaseError.message || "No se pudo cancelar la reserva en Bookeo.");
                return;
            }

            setStoredReservaStatus(reservaId, nextEstado);
            setReservaStatuses((currentStatuses) => ({
                ...currentStatuses,
                [reservaId]: nextEstado,
            }));
            setReservasError(`La reserva quedo en estado ${nextEstado} en este navegador, pero no se pudo sincronizar con los otros dispositivos.`);
        } finally {
            setSavingReservaId("");
            setActiveReservaActionsId("");
        }
    };

    const renderReservaState = (estado, reservaId) => (
        <span className="adminReservasState">
            {savingReservaId === reservaId ? "Guardando..." : estado === "confirmado" ? (
                <>
                    Confirmado <FaWhatsapp aria-hidden="true" />
                </>
            ) : estado === "cancelado" ? "Cancelado" : "Pendiente"}
        </span>
    );

    const hasWhatsAppNoResponseAlert = (booking) => {
        if (String(getCustomerName(booking)).toUpperCase().includes("EV#")) return false;
        if (!canSeeWhatsApp) return false;

        const bookingNumber = String(booking?.bookingNumber || booking?.id || booking?.bookingId || "");
        const automation = whatsAppConfirmationStatuses[bookingNumber];
        const normalizedStatus = normalizeOptionText(automation?.status).trim();
        if (!automation?.sentAt || normalizedStatus.includes("confirm") || normalizedStatus.includes("cancel")) {
            return false;
        }

        return Date.now() - Number(automation.sentAt) >= 3 * 60 * 60 * 1000;
    };

    const renderWhatsAppAutomationStatus = (booking) => {
        if (String(getCustomerName(booking)).toUpperCase().includes("EV#")) return null;
        if (!canSeeWhatsApp) return null;

        const bookingNumber = String(booking?.bookingNumber || booking?.id || booking?.bookingId || "");
        const automation = whatsAppConfirmationStatuses[bookingNumber];
        if (!automation) {
            return <span className="adminWhatsAppAutomation adminWhatsAppAutomation--not-sent">Mensaje no enviado.</span>;
        }

        const deliveryError = automation.deliveryErrors?.[0]?.message || automation.deliveryErrors?.[0]?.title || "";
        if (automation.status === "error" || automation.status === "auto_cancel_error" || automation.deliveryStatus === "failed") {
            return (
                <span className="adminWhatsAppAutomation adminWhatsAppAutomation--error">
                    Error en el envio: {automation.autoCancellationError || automation.lastError || deliveryError || "Error desconocido"}
                </span>
            );
        }

        if (automation.status === "auto_canceling") {
            return <span className="adminWhatsAppAutomation adminWhatsAppAutomation--sending">Cancelando automaticamente...</span>;
        }

        if (automation.status === "sending") {
            return <span className="adminWhatsAppAutomation adminWhatsAppAutomation--sending">Enviando mensaje...</span>;
        }

        if (!automation.sentAt) {
            return <span className="adminWhatsAppAutomation adminWhatsAppAutomation--not-sent">Mensaje no enviado.</span>;
        }

        const sentTime = new Intl.DateTimeFormat("es-AR", {
            timeZone: "America/Argentina/Buenos_Aires",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
        }).format(new Date(Number(automation.sentAt)));
        const hasBeenWaitingForThreeHours = hasWhatsAppNoResponseAlert(booking);

        return (
            <span className="adminWhatsAppAutomationWrap">
                <span className="adminWhatsAppAutomation adminWhatsAppAutomation--sent">
                    Mensaje enviado ({sentTime}hs).
                </span>
                {hasBeenWaitingForThreeHours && (
                    <span className="adminWhatsAppAutomation adminWhatsAppAutomation--warning">
                        Sin respuesta, mensaje enviado hace mas de 3hs
                    </span>
                )}
            </span>
        );
    };

    const renderBookingPhone = (booking) => {
        const bookingNumber = getBookingKey(booking);
        const automation = whatsAppConfirmationStatuses[bookingNumber];
        const phone = automation?.correctedPhone || getBookingPhone(booking);
        if (!canSeeWhatsApp) return <span>Tel: {phone || "Sin teléfono"}</span>;
        return <BookingPhoneEditor key={bookingNumber}
            bookingNumber={bookingNumber} phone={phone} user={user}
            sending={["sending", "auto_canceling"].includes(automation?.status)}
            canResend={!["confirmado", "cancelado"].includes(getReservaEstado(bookingNumber, booking))
                && !String(getCustomerName(booking)).toUpperCase().includes("EV#")
                && Date.parse(booking.startTime || booking.event?.startTime || booking.slot?.startTime) > Date.now()}
            onSaved={(correctedPhone) => setWhatsAppConfirmationStatuses((previous) => ({
                ...previous, [bookingNumber]: { ...previous[bookingNumber], correctedPhone },
            }))}
        />;
    };

    const renderBookingPhoto = (booking) => {
        if (!canSeeWhatsApp) return null;
        const bookingNumber = getBookingKey(booking);
        return <BookingPhotoButton
            booking={booking}
            user={user} bookingNumber={bookingNumber} customerName={getCustomerName(booking)}
            phone={whatsAppConfirmationStatuses[bookingNumber]?.correctedPhone || getBookingPhone(booking)} cancelled={getReservaEstado(bookingNumber, booking) === "cancelado"}
            status={bookingPhotoStatuses[bookingNumber]}
            onSent={(result) => setBookingPhotoStatuses((previous) => ({
                ...previous, [bookingNumber]: { ...previous[bookingNumber], ...result },
            }))}
        />;
    };

    const renderReservaActions = (booking, reservaId) => {
        if (activeReservaActionsId !== reservaId) return null;

        const estado = getReservaEstado(reservaId, booking);
        const isSaving = savingReservaId === reservaId;
        const isCanceledInBookeo = isBookingCanceled(booking);

        return (
            <span className="adminReservasActions">
                <button
                    type="button"
                    className={estado === "pendiente" ? "active" : ""}
                    disabled={isSaving || isCanceledInBookeo}
                    onClick={(event) => {
                        event.stopPropagation();
                        setReservaStatus(booking, "pendiente");
                    }}
                >
                    Pendiente
                </button>
                <button
                    type="button"
                    className={estado === "confirmado" ? "active" : ""}
                    disabled={isSaving || isCanceledInBookeo}
                    onClick={(event) => {
                        event.stopPropagation();
                        setReservaStatus(booking, "confirmado");
                    }}
                >
                    Confirmar
                </button>
                <button
                    type="button"
                    className={estado === "cancelado" ? "active" : ""}
                    disabled={isSaving}
                    onClick={(event) => {
                        event.stopPropagation();
                        setReservaStatus(booking, "cancelado");
                    }}
                >
                    Cancelar
                </button>
            </span>
        );
    };

    const renderReservaCustomerName = (booking) => {
        const reservasCount = getReservasCountForCustomer(booking);

        return (
            <>
                {getCustomerName(booking)}
                {reservasCount >= 2 && (
                    <span className="adminReservasCustomerCount" title={`${reservasCount} reservas para este dia`}>
                        {reservasCount}
                    </span>
                )}
            </>
        );
    };

    const renderReservaGridCell = (product, item) => {
        if (!item) return <div className="adminReservasSlot adminReservasSlot--empty" />;

        const { key, timeKey, slot, booking } = item;
        const reservaId = booking ? getBookingKey(booking) : "";
        const estado = getReservaEstado(reservaId, booking);
        const promotionInfo = booking ? getPromotionInfo(booking) : null;
        const bookingOptions = booking ? getBookingOptions(booking) : [];
        const isBlocked = !booking && isBlockedSlot(slot);
        const timeLabel = formatSlotTimeLabel(slot?.startTime || getBookingStartTime(booking)) || timeKey;

        if (!booking) {
            return (
                <div className={`adminReservasSlot ${isBlocked ? "adminReservasSlot--blocked" : "adminReservasSlot--free"}`} key={key}>
                    <strong>{timeLabel}</strong>
                    {isBlocked ? (
                        <>
                            <p>Turno bloqueado</p>
                            <p>No disponible en Bookeo</p>
                        </>
                    ) : (
                        <>
                            <p>0 reservados</p>
                            <p>{getMaxCapacity(product, slot)} disponible</p>
                        </>
                    )}
                </div>
            );
        }

        return (
            <article
                role="button"
                tabIndex={0}
                className={`adminReservasSlot adminReservasSlot--booked ${estado === "confirmado" ? "adminReservasSlot--confirmed" : ""} ${estado === "cancelado" ? "adminReservasSlot--cancelled" : ""} ${hasWhatsAppNoResponseAlert(booking) ? "adminReservasSlot--whatsapp-alert" : ""}`}
                key={key}
                aria-disabled={savingReservaId === reservaId}
                onClick={() => openReservaActions(booking)}
                onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        openReservaActions(booking);
                    }
                }}
                title="Click para cambiar estado"
            >
                <span className="adminReservasSlotTop">
                    <strong>{timeLabel}</strong>
                    {wasCreatedInLast24Hours(booking) && <NewBadgeIcon />}
                </span>
                <span className="adminReservasCustomer">{renderReservaCustomerName(booking)}</span>
                <span>{getParticipantsCount(booking) || "-"} PAX</span>
                {bookingOptions.map((option) => (
                    <span className="adminReservasTag" key={`${reservaId}-${option}`}>
                        {option}
                    </span>
                ))}
                {promotionInfo?.value && (
                    <span className={`adminReservasPromo ${promotionInfo.source === "promotionName" ? "adminReservasPromo--name" : ""}`}>
                        Promo: {promotionInfo.value}
                    </span>
                )}
                <span>Creada: {formatDateTime(getCreatedAt(booking))}</span>
                {renderBookingPhone(booking)}
                {renderWhatsAppAutomationStatus(booking)}
                {renderReservaState(estado, reservaId)}
                {renderReservaActions(booking, reservaId)}
                {renderBookingPhoto(booking)}
            </article>
        );
    };

    const copyReservasExcelData = async (reservaId, values) => {
        const text = Array.isArray(values?.[0])
            ? values.map((row) => row.map((value) => String(value ?? "")).join("\t")).join("\n")
            : values.map((value) => String(value ?? "")).join("\t");

        try {
            if (navigator?.clipboard?.writeText) {
                await navigator.clipboard.writeText(text);
            } else {
                const textarea = document.createElement("textarea");
                textarea.value = text;
                textarea.setAttribute("readonly", "");
                textarea.style.position = "fixed";
                textarea.style.opacity = "0";
                document.body.appendChild(textarea);
                textarea.select();
                document.execCommand("copy");
                document.body.removeChild(textarea);
            }

            setCopiedExcelReservaId(reservaId);
            window.setTimeout(() => {
                setCopiedExcelReservaId((currentId) => currentId === reservaId ? "" : currentId);
            }, 1200);
        } catch {
            setReservasError("No se pudieron copiar los datos de la reserva.");
        }
    };

    const getReservaExcelCopyValues = (booking, product) => {
        const reservaId = getBookingKey(booking);
        const promotionInfo = getPromotionInfo(booking);

        return [
            reservaId,
            getCustomerName(booking),
            getBookingPhone(booking),
            promotionInfo?.value || "",
            getBookingKidsValue(booking, product),
            getBookingRoomsValue(booking),
            "",
            "",
            "",
            getParticipantsCount(booking) || "",
            formatBookingFinalPriceForCopy(booking),
        ];
    };

    const copyAllReservasExcelData = (product, productItems) => {
        const rows = productItems.map((item) => (
            item?.booking
                ? getReservaExcelCopyValues(item.booking, product)
                : Array(11).fill("")
        ));

        if (rows.length === 0) return;

        copyReservasExcelData(`${getProductId(product)}-all`, rows);
    };

    const getReservasExcelStatusLabel = ({ booking, estado, isBlocked }) => {
        if (isBlocked) return "Bloq";
        if (!booking) return "";
        if (booking && isExcelEventBooking(booking)) return "EV";
        if (estado === "confirmado") return "OK";
        if (estado === "cancelado") return "Cancel";

        return "Stand";
    };

    const renderReservasExcelRow = (product, item, index) => {
        const booking = item?.booking;
        const timeKey = item?.timeKey || "";
        const timeLabel = formatSlotTimeLabel(item?.slot?.startTime || getBookingStartTime(booking)) || timeKey;

        if (!booking) {
            const isBlocked = isBlockedSlot(item?.slot);

            return (
                <tr className={isBlocked ? "adminReservasExcelRow--blocked" : "adminReservasExcelRow--free"} key={item?.key || `${getProductId(product)}-${index}`}>
                    <td>{index + 1}</td>
                    <td>{getReservasExcelStatusLabel({ isBlocked })}</td>
                    <td />
                    <td />
                    <td>{timeLabel}</td>
                    <td />
                    <td />
                    <td />
                    <td />
                    <td />
                    <td />
                    <td />
                    <td />
                    <td />
                    <td />
                    <td />
                </tr>
            );
        }

        const reservaId = getBookingKey(booking);
        const estado = getReservaEstado(reservaId, booking);
        const customerName = getCustomerName(booking);
        const reservasCount = getReservasCountForCustomer(booking);
        const promotionInfo = getPromotionInfo(booking);
        const phone = getBookingPhone(booking);
        const promo = promotionInfo?.value || "";
        const kids = getBookingKidsValue(booking, product);
        const rooms = getBookingRoomsValue(booking);
        const pax = getParticipantsCount(booking) || "";
        const finalPrice = formatBookingFinalPrice(booking);
        const statusLabel = getReservasExcelStatusLabel({ booking, estado });
        const qReserva = estado === "cancelado" ? "" : "1";
        const copyValues = getReservaExcelCopyValues(booking, product);
        const rowClassName = [
            "adminReservasExcelRow--booked",
            estado === "confirmado" ? "adminReservasExcelRow--confirmed" : "",
            estado === "cancelado" ? "adminReservasExcelRow--cancelled" : "",
            isExcelEventBooking(booking) ? "adminReservasExcelRow--event" : "",
        ].filter(Boolean).join(" ");

        return (
            <tr
                className={rowClassName}
                key={item.key}
                role="button"
                tabIndex={0}
                onClick={() => copyReservasExcelData(reservaId, copyValues)}
                onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        copyReservasExcelData(reservaId, copyValues);
                    }
                }}
                title="Copiar datos desde # RES"
            >
                <td>
                    <span className="adminReservasExcelIndex">
                        {index + 1}
                        {wasCreatedInLast24Hours(booking) && <NewBadgeIcon />}
                        {reservasCount >= 2 && (
                            <span className="adminReservasCustomerCount" title={`${reservasCount} reservas para este dia`}>
                                {reservasCount}
                            </span>
                        )}
                        {copiedExcelReservaId === reservaId && (
                            <span className="adminReservasExcelCopied">Copiado</span>
                        )}
                    </span>
                </td>
                <td>{statusLabel}</td>
                <td />
                <td>{qReserva}</td>
                <td>{timeLabel}</td>
                <td>{reservaId}</td>
                <td>{customerName}</td>
                <td>{phone}</td>
                <td>{promo}</td>
                <td>{kids}</td>
                <td>{rooms}</td>
                <td />
                <td />
                <td />
                <td>{pax}</td>
                <td>{finalPrice}</td>
            </tr>
        );
    };

    const renderReservasExcelTotalRow = (product, productItems) => {
        const productId = getProductId(product);
        const totals = productItems.reduce((acc, item) => {
            if (!item?.booking) return acc;

            const estado = getReservaEstado(getBookingKey(item.booking), item.booking);

            if (estado !== "cancelado") acc.reservas += 1;
            if (estado === "confirmado") {
                acc.price += getBookingFinalPrice(item.booking);
            }
            return acc;
        }, { reservas: 0, price: 0 });

        return (
            <tr className="adminReservasExcelTotalRow" key={`${productId}-excel-total`}>
                <td>TOTAL</td>
                <td />
                <td />
                <td>{totals.reservas || ""}</td>
                <td />
                <td />
                <td />
                <td />
                <td />
                <td />
                <td />
                <td />
                <td />
                <td />
                <td />
                <td>{totals.price ? formatMoneyFieldValue(totals.price) : ""}</td>
            </tr>
        );
    };

    if (isCheckingAuth) {
        return (
            <div id="adminComponentLogin">
                <p>GAME HOUSE</p>
                <h1>Panel de administracion</h1>
                <span>Cargando...</span>
            </div>
        );
    }

    if (user) {
        return (
            <div id="adminComponentMain">
                <aside>
                    <div>
                        <p>GAME HOUSE</p>
                        <span>{user.email}</span>
                    </div>
                    <div className="adminAsideMenu">
                        {canSeeExpenses && <button className={settings === "expenses" ? "active" : ""} onClick={() => setSettings("expenses")}>Solicitud de gasto</button>}
                        {canSeeReservas && <button
                            className={settings === "reservas" ? "active" : ""}
                            onClick={() => setSettings("reservas")}
                        >
                            Reservas
                        </button>}
                        {canSeeGiftCards && <button
                            className={settings === "gift-cards" ? "active" : ""}
                            onClick={() => setSettings("gift-cards")}
                        >
                            Gift-Cards
                        </button>}
                        {canSeeWhatsApp && (
                            <button
                                className={settings === "whatsapp" ? "active" : ""}
                                onClick={() => setSettings("whatsapp")}
                                aria-label={hasNewWhatsAppMessages ? "WhatsApp: mensajes nuevos" : "WhatsApp"}
                            >
                                WhatsApp
                                {hasNewWhatsAppMessages && <span className="adminWhatsAppNotificationDot" aria-hidden="true" />}
                            </button>
                        )}
                        {canSeePopup && <button className={settings === "popup" ? "active" : ""} onClick={() => setSettings("popup")}>Popup promocional</button>}
                        {canSeeVenueHours && <button className={settings === "horarios" ? "active" : ""} onClick={() => setSettings("horarios")}>Horarios</button>}
                        {canSeeBirthdays && <button className={settings === "cumpleanios" ? "active" : ""} onClick={() => setSettings("cumpleanios")}>Cumpleaños</button>}
                        {canSeePrecios && (
                            <button
                                className={settings === "precios" ? "active" : ""}
                                onClick={() => setSettings("precios")}
                            >
                                Precios
                            </button>
                        )}
                    </div>
                    <button onClick={logout}>
                        Cerrar sesion
                    </button>
                </aside>
                {accessError && <p role="alert">{accessError}</p>}
                {!access && !accessError && <p role="status">Verificando permisos…</p>}
                {access && permissions.length === 0 && <p>No tenés acceso al panel de administración.</p>}
                {canSeeExpenses && settings === "expenses" && <AdminExpenses key={user.uid} user={user} />}
                {canSeePopup && settings === "popup" && <AdminPopupSettings key={user.uid} user={user} />}
                {canSeeVenueHours && settings === "horarios" && <AdminVenueHours key={user.uid} user={user} />}
                {canSeeBirthdays && settings === "cumpleanios" && <AdminBirthdays key={user.uid} user={user} />}
                {
                    canSeeGiftCards && settings === "gift-cards" && (
                        <div id="adminGiftCards">
                            <h1>Gift-Cards</h1>
                            <p>Lista de Gift-Cards registradas:</p>

                            {isLoadingGiftCards && <p>Cargando gift cards...</p>}
                            {giftCardsError && <span>{giftCardsError}</span>}
                            {!isLoadingGiftCards && !giftCardsError && giftCards.length === 0 && (
                                <p>No hay gift cards registradas.</p>
                            )}

                            <div id="adminGiftCardsList">
                                {giftCards.map((giftCard) => (
                                    <article key={giftCard.id}>
                                        <h2>{formatFieldValue(giftCard["codigo-gift-card"])}</h2>
                                        <div>
                                            {giftCardFields.map(([fieldName, label, fallbackFieldName]) => (
                                                <p key={fieldName}>
                                                    <span>{label}</span>
                                                    <b>{formatGiftCardFieldValue(giftCard, fieldName, fallbackFieldName, precios)}</b>
                                                </p>
                                            ))}
                                        </div>
                                        <button
                                            type="button"
                                            className="deleteGiftCardButton"
                                            disabled={deletingGiftCardId === giftCard.id}
                                            onClick={() => deleteGiftCard(giftCard)}
                                        >
                                            {deletingGiftCardId === giftCard.id ? "Eliminando..." : "Eliminar gift card"}
                                        </button>
                                    </article>
                                ))}
                            </div>
                        </div>
                    )
                }

                {
                    canSeeWhatsApp && settings === "whatsapp" && (
                        <div id="adminWhatsAppMessages">
                            <header className="adminWhatsAppHeader">
                                <div>
                                    <h1>Mensajes de WhatsApp</h1>
                                    <p>Personas que escribieron al bot en lugar de usar los botones.</p>
                                </div>
                                <div>
                                    <span>
                                        {whatsAppCases.filter((whatsAppCase) => !whatsAppCase.reviewed).length} casos pendientes
                                    </span>
                                    <span>Actualización automática</span>
                                </div>
                            </header>

                            {isLoadingWhatsAppMessages && whatsAppMessages.length === 0 && <p>Cargando mensajes...</p>}
                            {whatsAppMessagesError && <span className="adminWhatsAppError">{whatsAppMessagesError}</span>}
                            {!isLoadingWhatsAppMessages && hasLoadedWhatsAppMessages && whatsAppMessages.length === 0 && (
                                <p>No hay mensajes para revisar.</p>
                            )}

                            <div className="adminWhatsAppList">
                                {whatsAppCases.map((whatsAppCase) => (
                                    <article
                                        key={whatsAppCase.caseId}
                                        className={`${whatsAppCase.reviewed ? "reviewed" : "pending"} ${formatWhatsAppBookingStatus(whatsAppCase.bookingStatus || whatsAppCase.bookeoStatus) === "Cancelada" ? "cancelled" : ""}`}
                                    >
                                        <div className="adminWhatsAppMessageTop">
                                            <div>
                                                <span className="adminWhatsAppReviewState">
                                                    {whatsAppCase.reviewed ? "Revisado" : "Pendiente"}
                                                </span>
                                                <time>{whatsAppCase.messages.length} {whatsAppCase.messages.length === 1 ? "mensaje" : "mensajes"}</time>
                                            </div>
                                            <a
                                                href={`https://wa.me/${whatsAppCase.phone}`}
                                                target="_blank"
                                                rel="noreferrer"
                                            >
                                                <FaWhatsapp /> Contactar
                                            </a>
                                        </div>

                                        <div className="adminWhatsAppConversation">
                                            {whatsAppCase.messages.map((message) => (
                                                <blockquote key={message.id}>
                                                    <time>{formatWhatsAppDate(message.receivedAt)}</time>
                                                    <span>{message.incomingText || "Mensaje sin texto"}</span>
                                                </blockquote>
                                            ))}
                                        </div>

                                        <div className="adminWhatsAppBookingInfo">
                                            <p><span>Cliente</span><b>{whatsAppCase.customerName || "Sin identificar"}</b></p>
                                            <p><span>Telefono</span><b>+{whatsAppCase.phone}</b></p>
                                            <p><span>Reserva</span><b>{whatsAppCase.bookingNumber || "Sin vincular"}</b></p>
                                            <p><span>Sala</span><b>{whatsAppCase.roomName || "Sin identificar"}</b></p>
                                            <p><span>Horario</span><b>{whatsAppCase.startTime ? formatWhatsAppDate(new Date(whatsAppCase.startTime).getTime()) : "Sin identificar"}</b></p>
                                            <p>
                                                <span>Estado</span>
                                                <b>{formatWhatsAppBookingStatus(whatsAppCase.bookingStatus || whatsAppCase.bookeoStatus)}</b>
                                            </p>
                                        </div>

                                        <div className="adminWhatsAppCaseActions">
                                            <button
                                                type="button"
                                                className="adminWhatsAppReviewButton"
                                                disabled={savingWhatsAppMessageId === whatsAppCase.caseId || deletingWhatsAppCaseId === whatsAppCase.caseId}
                                                onClick={() => toggleWhatsAppCaseReviewed(whatsAppCase)}
                                            >
                                                {savingWhatsAppMessageId === whatsAppCase.caseId
                                                    ? "Guardando..."
                                                    : whatsAppCase.reviewed ? "Marcar pendiente" : "Marcar revisado"}
                                            </button>
                                            <button
                                                type="button"
                                                className="adminWhatsAppDeleteButton"
                                                disabled={deletingWhatsAppCaseId === whatsAppCase.caseId || savingWhatsAppMessageId === whatsAppCase.caseId}
                                                onClick={() => deleteWhatsAppCase(whatsAppCase)}
                                            >
                                                {deletingWhatsAppCaseId === whatsAppCase.caseId ? "Eliminando..." : "Eliminar"}
                                            </button>
                                        </div>
                                    </article>
                                ))}
                            </div>

                            {whatsAppCursor && (
                                <button
                                    type="button"
                                    className="adminWhatsAppLoadMore"
                                    disabled={isLoadingWhatsAppMessages}
                                    onClick={loadMoreWhatsAppMessages}
                                >
                                    {isLoadingWhatsAppMessages ? "Cargando..." : "Cargar mas mensajes"}
                                </button>
                            )}
                        </div>
                    )
                }

                {
                    canSeePrecios && settings === "precios" && (
                        <div id="adminPrecios">
                            <h1>Precios</h1>
                            <p>Lista de precios registrados:</p>

                            {isLoadingPrecios && <p>Cargando precios...</p>}
                            {preciosError && <span>{preciosError}</span>}
                            {!isLoadingPrecios && !preciosError && precios.length === 0 && (
                                <p>No hay precios registrados.</p>
                            )}

                            <div id="adminPreciosList">
                                {precios.map((precio) => (
                                    <article key={precio.id}>
                                        <h2>{formatFieldValue(precio["cantidad"])}</h2>
                                        <div>
                                            {precioFields.map(([fieldName, label]) => (
                                                <p key={fieldName}>
                                                    {fieldName === "precio" ? (
                                                        <>
                                                            <label htmlFor={`${precio.id}-${fieldName}`}>{label}</label>
                                                            <input
                                                                id={`${precio.id}-${fieldName}`}
                                                                type="number"
                                                                min="1"
                                                                step="0.01"
                                                                value={precio[fieldName]}
                                                                onChange={(e) => updatePrecioField(precio.id, fieldName, e.target.value)}
                                                            />
                                                        </>
                                                    ) : (
                                                        <>
                                                            <span>{label}</span>
                                                            <b>{formatFieldValue(precio[fieldName])}</b>
                                                        </>
                                                    )}
                                                </p>
                                            ))}
                                        </div>
                                        <button
                                            type="button"
                                            disabled={savingPrecioId === precio.id}
                                            onClick={() => savePrecio(precio)}
                                        >
                                            {savingPrecioId === precio.id ? "Guardando..." : "Guardar cambios"}
                                        </button>
                                    </article>
                                ))}
                            </div>
                            {precioSuccess && <p>{precioSuccess}</p>}
                        </div>
                    )
                }

                {
                    canSeeReservas && settings == "reservas" && (
                        <div id="adminReservas">
                            <div className="adminReservasStickyMenu">
                                <div className="adminReservasHeader">
                                    <div>
                                        <h1>Reservas</h1>
                                        <p>Turnos por sala para el dia seleccionado.</p>
                                    </div>
                                    <div className="adminReservasControls">
                                        <div className="adminReservasDatePicker">
                                            <span>Dia</span>
                                            <button
                                                type="button"
                                                className={`adminReservasDateButton ${showReservasCalendar ? "adminReservasDateButton--open" : ""}`}
                                                onClick={() => setShowReservasCalendar((currentValue) => !currentValue)}
                                            >
                                                <span>{formatReservaDateLabel(reservasDate)}</span>
                                                <i aria-hidden="true" />
                                            </button>
                                            {showReservasCalendar && (
                                                <div className="adminReservasCalendarWrap">
                                                    <Calendar
                                                        calendarType="iso8601"
                                                        className="adminReservasCalendar"
                                                        formatMonthYear={formatReservasMonthYear}
                                                        formatShortWeekday={formatReservasWeekday}
                                                        locale="es-AR"
                                                        next2Label={null}
                                                        onChange={(value) => {
                                                            setReservasDate(getDateInputValue(value));
                                                            setShowReservasCalendar(false);
                                                        }}
                                                        prev2Label={null}
                                                        showNeighboringMonth={false}
                                                        value={getDateFromInputValue(reservasDate)}
                                                    />
                                                </div>
                                            )}
                                        </div>
                                        <label className="adminReservasSelectField">
                                            <span>Sede</span>
                                            <select value={reservasVenue} onChange={(e) => setReservasVenue(e.target.value)}>
                                                {reservasProductSections.map((section) => (
                                                    <option key={section.key} value={section.key}>{section.title}</option>
                                                ))}
                                            </select>
                                        </label>
                                        <div className="adminReservasViewSwitch" aria-label="Cambiar vista">
                                            <span>Vista</span>
                                            <div>
                                                <button
                                                    type="button"
                                                    className={reservasViewMode === "grid" ? "active" : ""}
                                                    onClick={() => setReservasViewMode("grid")}
                                                >
                                                    Cuadricula
                                                </button>
                                                <button
                                                    type="button"
                                                    className={reservasViewMode === "list" ? "active" : ""}
                                                    onClick={() => setReservasViewMode("list")}
                                                >
                                                    Lista
                                                </button>
                                                <button
                                                    type="button"
                                                    className={reservasViewMode === "excel" ? "active" : ""}
                                                    onClick={() => setReservasViewMode("excel")}
                                                >
                                                    Excel
                                                </button>
                                            </div>
                                        </div>
                                        <label className={`adminReservasSelectField adminReservasOrderField ${reservasViewMode !== "list" ? "adminReservasOrderField--hidden" : ""}`}>
                                            <span>Ordenar</span>
                                            <select
                                                value={reservasListOrder}
                                                onChange={(e) => setReservasListOrder(e.target.value)}
                                                disabled={reservasViewMode !== "list"}
                                            >
                                                <option value="recent">Recientes</option>
                                                <option value="room">Por sala</option>
                                            </select>
                                        </label>
                                        <label className="adminReservasSearchField">
                                            <span>Buscar</span>
                                            <input
                                                type="search"
                                                value={reservasSearchQuery}
                                                onChange={(e) => setReservasSearchQuery(e.target.value)}
                                                placeholder="Reserva, nombre, tel..."
                                            />
                                        </label>
                                    </div>
                                </div>

                                <div className="adminReservasSummary" aria-label="Resumen del dia seleccionado">
                                    <div>
                                        <span>Cantidad de reservas</span>
                                        <strong>{reservasSummary.total}</strong>
                                    </div>
                                    <div>
                                        <span>Confirmadas</span>
                                        <strong>{reservasSummary.confirmadas}</strong>
                                    </div>
                                    <div>
                                        <span>Pendientes</span>
                                        <strong>{reservasSummary.pendientes}</strong>
                                    </div>
                                    <div>
                                        <span>Recuperadas</span>
                                        <strong>{reservasSummary.recuperadas}</strong>
                                    </div>
                                    <div>
                                        <span>Canceladas</span>
                                        <strong>{reservasSummary.canceladas}</strong>
                                    </div>
                                </div>
                            </div>

                            {isLoadingReservas && <p className="adminReservasStatus">Cargando reservas...</p>}
                            {reservasError && <span className="adminReservasError">{reservasError}</span>}
                            {reservasSyncWarning && <span className="adminReservasWarning">{reservasSyncWarning}</span>}
                            {!isLoadingReservas && !reservasError && reservasProducts.length === 0 && (
                                <p className="adminReservasStatus">No hay salas disponibles para mostrar.</p>
                            )}
                            {!isLoadingReservas && !reservasError && reservasProducts.length > 0 && reservasViewMode === "grid" && !hasFilteredReservasItems && (
                                <p className="adminReservasStatus">{normalizedReservasSearchQuery ? "No hay resultados para la busqueda." : `No hay turnos para este dia en ${activeReservasSection.title}.`}</p>
                            )}
                            {!isLoadingReservas && !reservasError && reservasProducts.length > 0 && reservasViewMode === "list" && filteredActiveReservasBookings.length === 0 && (
                                <p className="adminReservasStatus">{normalizedReservasSearchQuery ? "No hay resultados para la busqueda." : `No hay reservas para este dia en ${activeReservasSection.title}.`}</p>
                            )}
                            {!isLoadingReservas && !reservasError && reservasProducts.length > 0 && reservasViewMode === "excel" && !hasFilteredReservasItems && (
                                <p className="adminReservasStatus">{normalizedReservasSearchQuery ? "No hay resultados para la busqueda." : `No hay turnos para este dia en ${activeReservasSection.title}.`}</p>
                            )}

                            {reservasProducts.length > 0 && reservasViewMode === "grid" && hasFilteredReservasItems && (
                                <div className="adminReservasVenueList">
                                    <section className="adminReservasVenueSection">
                                            <h2>{activeReservasSection.title}</h2>
                                            <AdminReservasRoomHeader products={activeReservasSection.products} tableRef={reservasTableRef} />
                                            <div className="adminReservasTableWrap" ref={reservasTableRef} tabIndex={0} role="region" aria-label="Reservas por sala. Desplazá horizontalmente para ver todas las salas.">
                                                <div className="adminReservasTable">
                                                    <div
                                                        className="adminReservasGrid"
                                                        style={{
                                                            gridTemplateColumns: `repeat(${activeReservasSection.products.length}, minmax(220px, 1fr))`,
                                                            maxWidth: `${activeReservasSection.products.length * 280}px`,
                                                        }}
                                                    >
                                                        {filteredReservasGridRows.map((row) => (
                                                            activeReservasSection.products.map((product) => {
                                                                const productId = getProductId(product);
                                                                const hourItems = row.itemsByProduct[productId] || [];

                                                                return (
                                                                    <div className="adminReservasHourCell" key={`${row.hourKey}-${productId}`}>
                                                                        {hourItems.length > 0 ? (
                                                                            hourItems.map((item) => renderReservaGridCell(product, item))
                                                                        ) : (
                                                                            renderReservaGridCell(product, null)
                                                                        )}
                                                                    </div>
                                                                );
                                                            })
                                                        ))}
                                                    </div>
                                                    {false && activeReservasSection.products.map((product) => (
                                                        <div className="adminReservasRoomColumn" key={getProductId(product)}>
                                                            <div className="adminReservasColumnHead">
                                                                {product.name || product.productCode || "Sala"}
                                                            </div>
                                                            <div className="adminReservasRoomSlots">
                                                                {(reservasItemsByProduct[getProductId(product)] || []).map(({ key, timeKey, slot, booking }) => {
                                                                    const reservaId = booking ? getBookingKey(booking) : "";
                                                                    const estado = getReservaEstado(reservaId, booking);
                                                                    const promotionInfo = booking ? getPromotionInfo(booking) : null;
                                                                    const bookingOptions = booking ? getBookingOptions(booking) : [];
                                                                    const isBlocked = !booking && isBlockedSlot(slot);

                                                                    if (!booking) {
                                                                        return (
                                                                            <div className={`adminReservasSlot ${isBlocked ? "adminReservasSlot--blocked" : "adminReservasSlot--free"}`} key={key}>
                                                                                <strong>{timeKey}</strong>
                                                                                {isBlocked ? (
                                                                                    <>
                                                                                        <p>Turno bloqueado</p>
                                                                                        <p>No disponible en Bookeo</p>
                                                                                    </>
                                                                                ) : (
                                                                                    <>
                                                                                        <p>0 reservados</p>
                                                                                        <p>{getMaxCapacity(product, slot)} disponible</p>
                                                                                    </>
                                                                                )}
                                                                            </div>
                                                                        );
                                                                    }

                                                                    return (
                                                                        <article
                                                                            role="button"
                                                                            tabIndex={0}
                                                                            className={`adminReservasSlot adminReservasSlot--booked ${estado === "confirmado" ? "adminReservasSlot--confirmed" : ""} ${estado === "cancelado" ? "adminReservasSlot--cancelled" : ""}`}
                                                                            key={key}
                                                                            aria-disabled={savingReservaId === reservaId}
                                                                            onClick={() => openReservaActions(booking)}
                                                                            onKeyDown={(event) => {
                                                                                if (event.key === "Enter" || event.key === " ") {
                                                                                    event.preventDefault();
                                                                                    openReservaActions(booking);
                                                                                }
                                                                            }}
                                                                            title="Click para cambiar estado"
                                                                        >
                                                                            <span className="adminReservasSlotTop">
                                                                                <strong>{timeKey}</strong>
                                                                                {wasCreatedInLast24Hours(booking) && <NewBadgeIcon />}
                                                                            </span>
                                                                            <span className="adminReservasCustomer">{renderReservaCustomerName(booking)}</span>
                                                                            <span>{getParticipantsCount(booking) || "-"} PAX</span>
                                                                            {bookingOptions.map((option) => (
                                                                                <span className="adminReservasTag" key={`${reservaId}-${option}`}>
                                                                                    {option}
                                                                                </span>
                                                                            ))}
                                                                            {promotionInfo?.value && (
                                                                                <span className={`adminReservasPromo ${promotionInfo.source === "promotionName" ? "adminReservasPromo--name" : ""}`}>
                                                                                    Promo: {promotionInfo.value}
                                                                                </span>
                                                                            )}
                                                                            <span>Creada: {formatDateTime(getCreatedAt(booking))}</span>
                                                                            {renderReservaState(estado, reservaId)}
                                                                            {renderReservaActions(booking, reservaId)}
                                                                            {renderBookingPhoto(booking)}
                                                                        </article>
                                                                    );
                                                                })}
                                                                {(reservasItemsByProduct[getProductId(product)] || []).length === 0 && (
                                                                    <div className="adminReservasNoSlots">
                                                                        Sin turnos
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                    </section>
                                </div>
                            )}
                            {reservasProducts.length > 0 && reservasViewMode === "list" && filteredActiveReservasBookings.length > 0 && (
                                <div className="adminReservasList">
                                    {visibleReservasBookings.map((booking, index) => {
                                        const reservaId = getBookingKey(booking);
                                        const estado = getReservaEstado(reservaId, booking);
                                        const productId = getBookingProductId(booking);
                                        const previousProductId = index > 0 ? getBookingProductId(visibleReservasBookings[index - 1]) : "";
                                        const product = reservasProductById[productId];
                                        const shouldShowRoomHeading = reservasListOrder === "room" && productId !== previousProductId;
                                        const promotionInfo = getPromotionInfo(booking);
                                        const bookingOptions = getBookingOptions(booking);

                                        return (
                                            <div className="adminReservasListGroup" key={reservaId}>
                                                {shouldShowRoomHeading && (
                                                    <h3>{product?.name || product?.productCode || "Sala"}</h3>
                                                )}
                                            <article
                                                role="button"
                                                tabIndex={0}
                                                className={`adminReservasListItem ${estado === "confirmado" ? "adminReservasListItem--confirmed" : ""} ${estado === "cancelado" ? "adminReservasListItem--cancelled" : ""} ${hasWhatsAppNoResponseAlert(booking) ? "adminReservasListItem--whatsapp-alert" : ""}`}
                                                aria-disabled={savingReservaId === reservaId}
                                                onClick={() => openReservaActions(booking)}
                                                onKeyDown={(event) => {
                                                    if (event.key === "Enter" || event.key === " ") {
                                                        event.preventDefault();
                                                        openReservaActions(booking);
                                                    }
                                                }}
                                                title="Click para cambiar estado"
                                            >
                                                <span className="adminReservasListTime">
                                                    <span>
                                                        <strong>{formatSlotTimeLabel(getBookingStartTime(booking))}</strong>
                                                        {wasCreatedInLast24Hours(booking) && <NewBadgeIcon />}
                                                    </span>
                                                    <small>Creada: {formatDateTime(getCreatedAt(booking))}</small>
                                                </span>
                                                <span className="adminReservasListMain">
                                                    <strong>{renderReservaCustomerName(booking)}</strong>
                                                    <small>{product?.name || product?.productCode || "Sala"} · {getParticipantsCount(booking) || "-"} PAX</small>
                                                </span>
                                                <span className="adminReservasListMeta">
                                                    {bookingOptions.map((option) => (
                                                        <span className="adminReservasTag" key={`${reservaId}-${option}`}>
                                                            {option}
                                                        </span>
                                                    ))}
                                                    {promotionInfo?.value && (
                                                        <span className={`adminReservasPromo ${promotionInfo.source === "promotionName" ? "adminReservasPromo--name" : ""}`}>
                                                            Promo: {promotionInfo.value}
                                                        </span>
                                                    )}
                                                </span>
                                                {renderBookingPhone(booking)}
                                                {renderWhatsAppAutomationStatus(booking)}
                                                {renderReservaState(estado, reservaId)}
                                                {renderReservaActions(booking, reservaId)}
                                                {renderBookingPhoto(booking)}
                                            </article>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                            {reservasProducts.length > 0 && reservasViewMode === "excel" && hasFilteredReservasItems && (
                                <div className="adminReservasExcelView">
                                    {activeReservasSection.products.map((product) => {
                                        const productId = getProductId(product);
                                        const productItems = filteredReservasItemsByProduct[productId] || [];

                                        return (
                                            <section className="adminReservasExcelSection" key={`excel-${productId}`}>
                                                <div className="adminReservasExcelSectionHeader">
                                                    <h2>{product.name || product.productCode || "Sala"}</h2>
                                                    <button
                                                        type="button"
                                                        disabled={!productItems.some((item) => item?.booking)}
                                                        onClick={() => copyAllReservasExcelData(product, productItems)}
                                                    >
                                                        {copiedExcelReservaId === `${productId}-all` ? "Copiado" : "Copiar reservas"}
                                                    </button>
                                                </div>
                                                {productItems.length > 0 ? (
                                                    <div className="adminReservasExcelTableWrap">
                                                        <table className="adminReservasExcelTable">
                                                            <thead>
                                                                <tr>
                                                                    <th>#</th>
                                                                    <th>STATUS</th>
                                                                    <th>WAP</th>
                                                                    <th>Q RES</th>
                                                                    <th>HS</th>
                                                                    <th># RES</th>
                                                                    <th>NOMBRE</th>
                                                                    <th>CELULAR</th>
                                                                    <th>PROMO</th>
                                                                    <th>NIÑOS</th>
                                                                    <th>SALAS</th>
                                                                    <th>AYUDA</th>
                                                                    <th>OPERA</th>
                                                                    <th>COBRA</th>
                                                                    <th>PAX</th>
                                                                    <th>$ Reserva</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {productItems.map((item, index) => renderReservasExcelRow(product, item, index))}
                                                                {renderReservasExcelTotalRow(product, productItems)}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                ) : (
                                                    <div className="adminReservasNoSlots">Sin turnos</div>
                                                )}
                                            </section>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )
                }
            </div>
        );
    }

    return (
        <div id="adminComponentLogin">
            <p>GAME HOUSE</p>
            <h1>Panel de administracion</h1>
            <form onSubmit={handleSubmit}>
                <input
                    type="email"
                    name="correo"
                    id="correo"
                    placeholder="Correo"
                    value={correo}
                    onChange={(e) => setCorreo(e.target.value)}
                />
                <input
                    type="password"
                    name="password"
                    id="password"
                    placeholder="Contrasena"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                />
                {error && <span>{error}</span>}
                <button type="submit" disabled={isLoading}>
                    {isLoading ? "Ingresando..." : "Iniciar sesion"}
                </button>
            </form>
        </div>
    );
};
