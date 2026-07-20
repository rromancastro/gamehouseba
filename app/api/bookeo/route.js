const BOOKEO_API_URL = "https://api.bookeo.com/v2";

const getBookeoConfig = () => {
    const apiKey = process.env.BOOKEO_API_KEY;
    const secretKey = process.env.BOOKEO_SECRET_KEY;

    if (!apiKey || !secretKey) {
        throw new Error("Faltan BOOKEO_API_KEY y/o BOOKEO_SECRET_KEY en el entorno.");
    }

    return { apiKey, secretKey };
};

const jsonResponse = (body, status = 200, headers = {}) => {
    if (status === 204 || status === 205) {
        return new Response(null, { status, headers });
    }

    return Response.json(body, { status, headers });
};

const appendAllowedParams = (url, source, allowedParams) => {
    allowedParams.forEach((param) => {
        const value = source.get(param);

        if (value !== null && value !== "") {
            url.searchParams.set(param, value);
        }
    });
};

const collectAllowedParams = (source, allowedParams) => {
    const url = new URL("https://local.test");
    appendAllowedParams(url, source, allowedParams);

    return Object.fromEntries(url.searchParams);
};

const parseBookeoResponse = async (response) => {
    const text = await response.text();

    if (!text) return null;

    try {
        return JSON.parse(text);
    } catch {
        return { message: text };
    }
};

const bookeoFetch = async (path, { method = "GET", query, body } = {}) => {
    const { apiKey, secretKey } = getBookeoConfig();
    const url = new URL(`${BOOKEO_API_URL}${path}`);

    if (query) {
        Object.entries(query).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== "") {
                url.searchParams.set(key, String(value));
            }
        });
    }

    const response = await fetch(url, {
        method,
        headers: {
            "Content-Type": "application/json",
            "X-Bookeo-apiKey": apiKey,
            "X-Bookeo-secretKey": secretKey,
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
    });

    const data = await parseBookeoResponse(response);
    const location = response.headers.get("location");

    if (!response.ok) {
        return {
            ok: false,
            status: response.status,
            payload: {
                error: "BOOKEO_REQUEST_FAILED",
                status: response.status,
                details: data,
            },
        };
    }

    return {
        ok: true,
        status: response.status,
        payload: location ? { ...data, location } : data,
    };
};

const handleBookeoResult = (result) => {
    return jsonResponse(result.payload, result.status);
};

const getActionConfig = {
    apikeyinfo: {
        path: "/settings/apikeyinfo",
        params: [],
    },
    products: {
        path: "/settings/products",
        params: ["itemsPerPage", "pageNavigationToken", "pageNumber"],
    },
    peopleCategories: {
        path: "/settings/peoplecategories",
        params: [],
    },
    customerFields: {
        path: "/settings/customercustomfields",
        params: [],
    },
    slots: {
        path: "/availability/slots",
        params: ["productId", "startTime", "endTime", "itemsPerPage", "pageNavigationToken", "pageNumber", "mode"],
    },
    bookings: {
        path: "/bookings",
        params: [
            "startTime",
            "endTime",
            "lastUpdatedStartTime",
            "lastUpdatedEndTime",
            "productId",
            "includeCanceled",
            "expandCustomer",
            "expandParticipants",
            "itemsPerPage",
            "pageNavigationToken",
            "pageNumber",
        ],
    },
};

const postActionConfig = {
    matchingSlots: {
        path: "/availability/matchingslots",
        params: ["itemsPerPage", "mode"],
    },
    hold: {
        path: "/holds",
        params: ["holdDurationSeconds", "previousHoldId"],
    },
    booking: {
        path: "/bookings",
        params: ["previousHoldId", "notifyUsers", "notifyCustomer", "sendCustomerReminders", "sendCustomerThankyou", "mode"],
    },
};

export async function GET(req) {
    try {
        const requestUrl = new URL(req.url);
        const action = requestUrl.searchParams.get("action") || "apikeyinfo";

        if (action === "booking") {
            const bookingNumber = requestUrl.searchParams.get("bookingNumber");

            if (!bookingNumber) {
                return jsonResponse({ error: "bookingNumber es requerido." }, 400);
            }

            const query = collectAllowedParams(requestUrl.searchParams, ["expandCustomer", "expandParticipants"]);

            return handleBookeoResult(await bookeoFetch(`/bookings/${encodeURIComponent(bookingNumber)}`, { query }));
        }

        if (action === "hold") {
            const holdId = requestUrl.searchParams.get("holdId");

            if (!holdId) {
                return jsonResponse({ error: "holdId es requerido." }, 400);
            }

            return handleBookeoResult(await bookeoFetch(`/holds/${encodeURIComponent(holdId)}`));
        }

        const config = getActionConfig[action];

        if (!config) {
            return jsonResponse({ error: "Accion GET de Bookeo no permitida." }, 400);
        }
        return handleBookeoResult(await bookeoFetch(config.path, { query: collectAllowedParams(requestUrl.searchParams, config.params) }));
    } catch (error) {
        return jsonResponse({ error: error.message }, 500);
    }
}

export async function POST(req) {
    try {
        const requestUrl = new URL(req.url);
        const body = await req.json();
        const action = body.action || requestUrl.searchParams.get("action");
        const config = postActionConfig[action];

        if (!config) {
            return jsonResponse({ error: "Accion POST de Bookeo no permitida." }, 400);
        }

        const { action: _action, ...bookeoBody } = body;

        return handleBookeoResult(
            await bookeoFetch(config.path, {
                method: "POST",
                query: collectAllowedParams(requestUrl.searchParams, config.params),
                body: bookeoBody,
            })
        );
    } catch (error) {
        return jsonResponse({ error: error.message }, 500);
    }
}

export async function DELETE(req) {
    try {
        const requestUrl = new URL(req.url);
        const action = requestUrl.searchParams.get("action");
        const holdId = requestUrl.searchParams.get("holdId");

        if (action === "booking") {
            const bookingNumber = requestUrl.searchParams.get("bookingNumber");

            if (!bookingNumber) {
                return jsonResponse({ error: "bookingNumber es requerido." }, 400);
            }

            return handleBookeoResult(
                await bookeoFetch(`/bookings/${encodeURIComponent(bookingNumber)}`, {
                    method: "DELETE",
                    query: collectAllowedParams(requestUrl.searchParams, [
                        "notifyUsers",
                        "notifyCustomer",
                        "applyCancellationPolicy",
                        "trackInCustomerHistory",
                        "reason",
                    ]),
                })
            );
        }

        if (!holdId) {
            return jsonResponse({ error: "holdId es requerido." }, 400);
        }

        return handleBookeoResult(
            await bookeoFetch(`/holds/${encodeURIComponent(holdId)}`, {
                method: "DELETE",
            })
        );
    } catch (error) {
        return jsonResponse({ error: error.message }, 500);
    }
}
