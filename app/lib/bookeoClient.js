import {captureBookeoResponse} from "./dashboard/syncOutbox.mjs";
import {scheduleDashboardSync} from "./dashboard/scheduleSync.js";
import { logBookeoApiCall } from "./bookeoApiLogger.js";

const BOOKEO_API_URL = "https://api.bookeo.com/v2";
const bookeoThrottleState = globalThis.__GAMEHOUSE_BOOKEO_THROTTLE__ || { blockedUntil: 0 };
globalThis.__GAMEHOUSE_BOOKEO_THROTTLE__ = bookeoThrottleState;

const getCredentials = () => {
    const apiKey = process.env.BOOKEO_API_KEY;
    const secretKey = process.env.BOOKEO_SECRET_KEY;

    if (!apiKey || !secretKey) {
        throw new Error("Faltan BOOKEO_API_KEY y/o BOOKEO_SECRET_KEY en el entorno.");
    }

    return { apiKey, secretKey };
};

export const requestBookeo = async (path, { method = "GET", query, body, signal, captureDashboard = true } = {}) => {
    if (bookeoThrottleState.blockedUntil > Date.now()) {
        const error = new Error("Bookeo solicito detener temporalmente las consultas.");
        error.status = 429;
        error.retryAfter = Math.ceil((bookeoThrottleState.blockedUntil - Date.now()) / 1000);
        error.bookeoRequestNotSent = true;
        throw error;
    }

    let credentials;
    try { credentials = getCredentials(); }
    catch (error) { error.bookeoRequestNotSent = true; throw error; }
    const { apiKey, secretKey } = credentials;
    const url = new URL(`${BOOKEO_API_URL}${path}`);

    Object.entries(query || {}).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") {
            url.searchParams.set(key, String(value));
        }
    });

    const startedAt = Date.now();
    let response;

    try {
        response = await fetch(url, {
            method,
            signal,
            headers: {
                "Content-Type": "application/json",
                "X-Bookeo-apiKey": apiKey,
                "X-Bookeo-secretKey": secretKey,
            },
            body: body ? JSON.stringify(body) : undefined,
            cache: "no-store",
        });
        logBookeoApiCall({
            source: "bookeoClient",
            method,
            path,
            query,
            status: response.status,
            durationMs: Date.now() - startedAt,
            retryAfter: response.headers.get("retry-after"),
        });
    } catch (error) {
        logBookeoApiCall({
            source: "bookeoClient",
            method,
            path,
            query,
            durationMs: Date.now() - startedAt,
            error: error?.message || "Network error",
        });
        throw error;
    }
    const text = await response.text();
    let data = null;

    if (text) {
        try {
            data = JSON.parse(text);
        } catch {
            data = { message: text };
        }
    }

    if (!response.ok) {
        const error = new Error(data?.message || data?.error || `Bookeo respondio con estado ${response.status}.`);
        error.status = response.status;
        // Set locally after receiving a response, never from its JSON body.
        // A network timeout has an uncertain outcome and must not get this flag.
        error.bookeoResponseReceived = true;
        error.details = data;
        if (response.status === 429) {
            const retryAfter = Math.max(Number(response.headers.get("retry-after")) || 60, 1);
            bookeoThrottleState.blockedUntil = Date.now() + retryAfter * 1000;
            error.retryAfter = retryAfter;
        }
        throw error;
    }

    if (captureDashboard) {
        const queued = await captureBookeoResponse(path, {method, payload:data, capturedAt:startedAt});
        if (queued) scheduleDashboardSync();
    }
    return data;
};
