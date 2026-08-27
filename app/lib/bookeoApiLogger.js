const SENSITIVE_QUERY_KEY = /(api.?key|secret|token|authorization|password|email|phone|customer|first.?name|last.?name)/i;

const sanitizeQuery = (query = {}) => Object.fromEntries(
    Object.entries(query)
        .filter(([, value]) => value !== undefined && value !== null && value !== "")
        .map(([key, value]) => [
            key,
            SENSITIVE_QUERY_KEY.test(key) ? "[REDACTED]" : String(value).slice(0, 200),
        ]),
);

export const logBookeoApiCall = ({
    source,
    method,
    path,
    query,
    attempt = 1,
    status,
    durationMs,
    retryAfter,
    error,
}) => {
    const entry = {
        timestamp: new Date().toISOString(),
        event: "bookeo_api_call",
        source,
        method: String(method || "GET").toUpperCase(),
        path,
        query: sanitizeQuery(query),
        attempt,
        status: status ?? "NETWORK_ERROR",
        ok: typeof status === "number" && status >= 200 && status < 300,
        durationMs,
    };

    if (retryAfter) entry.retryAfter = retryAfter;
    if (error) entry.error = String(error).slice(0, 300);

    // One JSON object per outbound request makes PM2 logs easy to inspect and aggregate.
    // Credentials and request bodies are deliberately excluded.
    console.info(`[BOOKEO_API] ${JSON.stringify(entry)}`);
};
