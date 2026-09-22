export const bookingStepPath = (locale, step) => {
    const english = locale === "en";
    const base = english ? "/en/book" : "/es/reservar";
    return base + (step === 2 ? (english ? "/details" : "/datos")
        : step === 3 ? (english ? "/completed" : "/completada") : "");
};

export const bookingStepFromPath = (pathname) => {
    const path = (pathname || "").replace(/\/$/, "");
    if (/\/(datos|details)$/.test(path)) return 2;
    if (/\/(completada|completed)$/.test(path)) return 3;
    return 1;
};
