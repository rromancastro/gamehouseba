export const POPUP_COLORS = { blue: "popUpBgBlue", violet: "popUpBgViolet", green: "popUpBgGreen" };
export const DEFAULT_POPUP_CONFIG = { enabled: false, title: "La primera pista es un descuento", subtitle: "Usá ESCAPE15 al reservar y conseguí un 15% OFF.", code: "ESCAPE15", color: "green" };
export const canManagePopup = (email = "") => {
    const normalizedEmail = String(email).trim().toLowerCase();
    return normalizedEmail === "flucero.gamehouse@gmail.com" || /^(admin|dev)(\.|$)/.test(normalizedEmail.split("@")[1] || "");
};
export function validatePopupConfig(value) {
    if (!value || typeof value.enabled !== "boolean" || !Object.hasOwn(POPUP_COLORS, value.color)) throw new Error("Estado o color inválido.");
    const result = { enabled: value.enabled, color: value.color };
    for (const [field, limit] of [["title", 160], ["subtitle", 400], ["code", 60]]) {
        if (typeof value[field] !== "string" || !value[field].trim() || value[field].trim().length > limit) throw new Error("Completá título, subtítulo y código respetando sus límites.");
        result[field] = value[field].trim();
    }
    return result;
}
