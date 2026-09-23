export const normalizeBookingPhone = (value) => typeof value === "string"
    ? value.trim().replace(/[\s()-]/g, "")
    : "";

export const getBookingPhoneError = (value) => {
    if (typeof value !== "string" || !value.trim()) return "required";
    if (!value.trim().startsWith("+")) return "countryCode";
    if (value.length > 40 || !/^\+[1-9][0-9]{7,14}$/.test(normalizeBookingPhone(value))) return "invalid";
    return "";
};
