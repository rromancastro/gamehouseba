import { hasAdminPermission } from './adminPermissions.mjs';
export const POPUP_COLORS = { blue: "popUpBgBlue", violet: "popUpBgViolet", green: "popUpBgGreen" };
export const DEFAULT_POPUP_CONFIG = { enabled: false, title: "La primera pista es un descuento", subtitle: "Usá ESCAPE15 al reservar y conseguí un 15% OFF.", code: "ESCAPE15", color: "green", startsAt: null, endsAt: null, delaySeconds: 12 };
export const canManagePopup = email => hasAdminPermission(email, 'popup');
export function createDefaultPopupSettings() {
    return { variants: [{ ...DEFAULT_POPUP_CONFIG }, { ...DEFAULT_POPUP_CONFIG }] };
}

// Dates entered in the admin always use Buenos Aires time, regardless of the device timezone.
export function popupDateTimeInput(value) {
    return value ? new Date(Date.parse(value) - 3 * 60 * 60 * 1000).toISOString().slice(0, 16) : "";
}
export function popupDateTimeValue(value) {
    return value ? `${value}:00-03:00` : null;
}

function validatePopupVariant(value) {
    if (!value || typeof value.enabled !== "boolean" || !Object.hasOwn(POPUP_COLORS, value.color)) throw new Error("Estado o color inválido.");
    const result = { enabled: value.enabled, color: value.color };
    for (const [field, limit] of [["title", 160], ["subtitle", 400], ["code", 60]]) {
        if (typeof value[field] !== "string" || !value[field].trim() || value[field].trim().length > limit) throw new Error("Completá título, subtítulo y código respetando sus límites.");
        result[field] = value[field].trim();
    }
    const delay = value.delaySeconds === undefined ? 12 : value.delaySeconds;
    if (typeof delay !== "number" || !Number.isInteger(delay) || delay < 0 || delay > 3600) throw new Error("La demora debe ser un número entero entre 0 y 3600 segundos.");
    result.delaySeconds = delay;
    for (const field of ["startsAt", "endsAt"]) {
        const date = value[field];
        if (date === undefined || date === null || date === "") { result[field] = null; continue; }
        if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})$/.test(date) || !Number.isFinite(Date.parse(date))) throw new Error("Ingresá una fecha y hora válidas.");
        const normalized = new Date(date).toISOString();
        // Date.parse normalizes impossible dates such as February 30; reject them.
        const offset = date.endsWith("Z") ? 0 : (date.slice(-6, -5) === "+" ? 1 : -1) * (Number(date.slice(-5, -3)) * 60 + Number(date.slice(-2)));
        if (new Date(Date.parse(date) + offset * 60000).toISOString().slice(0, 19) !== date.slice(0, 19)) throw new Error("Ingresá una fecha y hora válidas.");
        result[field] = normalized;
    }
    if (result.startsAt && result.endsAt && Date.parse(result.endsAt) <= Date.parse(result.startsAt)) throw new Error("La desactivación debe ser posterior a la activación.");
    return result;
}

export function validatePopupConfig(value) {
    if (!value || typeof value !== "object") throw new Error("Configuración de popup inválida.");
    // Preserve the existing promotion when reading the original single-popup format.
    if (!Object.hasOwn(value, "variants")) return { variants: [validatePopupVariant(value), { ...DEFAULT_POPUP_CONFIG }] };
    if (!Array.isArray(value.variants) || value.variants.length !== 2) throw new Error("Configurá exactamente dos variantes.");
    return { variants: value.variants.map(validatePopupVariant) };
}

export function isPopupActive(variant, now = Date.now()) {
    return variant.enabled && (!variant.startsAt || Date.parse(variant.startsAt) <= now) && (!variant.endsAt || now < Date.parse(variant.endsAt));
}

export function selectActivePopup(settings, now = Date.now()) {
    return settings.variants.find(variant => isPopupActive(variant, now)) || null;
}
