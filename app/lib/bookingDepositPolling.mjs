const STATUS_MESSAGE = 'No se pudo verificar el pago.';
const TRANSIENT_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

export function bookingDepositRetryAfter(value, now = Date.now()) {
    if (value === undefined || value === null || value === '') return null;
    const seconds = Number(value);
    if (Number.isFinite(seconds)) return seconds > 0 ? Math.ceil(seconds) : null;
    const until = Date.parse(value);
    return Number.isFinite(until) && until > now ? Math.ceil((until - now) / 1000) : null;
}

export async function readBookingDepositStatusResponse(response) {
    let data;
    try { data = await response.json(); }
    catch {
        if (response.ok) throw Object.assign(new Error(STATUS_MESSAGE), { status: 502 });
    }
    if (!response.ok) {
        const error = Object.assign(new Error(data?.error || STATUS_MESSAGE), { status: response.status });
        error.retryAfter = Math.max(bookingDepositRetryAfter(response.headers.get('retry-after')) || 0,
            bookingDepositRetryAfter(data?.retryAfter) || 0) || null;
        throw error;
    }
    if (!data || typeof data.status !== 'string') throw Object.assign(new Error(STATUS_MESSAGE), { status: 502 });
    return data;
}

// Used by the return page itself; timers are injectable so backoff, cancellation
// and the total request bound can be verified without waiting or real payments.
export function startBookingDepositPolling({ check, signal, onResult, onError, onChecking,
    schedule = setTimeout, cancel = clearTimeout, maxAttempts = 24 }) {
    let attempts = 0;
    let timer;
    let stopped = false;
    const active = () => !stopped && !signal?.aborted;
    const stop = () => {
        stopped = true;
        if (timer !== undefined) cancel(timer);
        signal?.removeEventListener('abort', stop);
    };
    signal?.addEventListener('abort', stop, { once: true });
    async function poll() {
        if (!active()) return;
        attempts += 1;
        let delay = null;
        onChecking(true);
        try {
            const data = await check(signal);
            if (!active()) return;
            onResult(data);
            onError('');
            if (['pending', 'processing'].includes(data.status) || (data.status === 'confirmed' && data.analyticsPending === true)) {
                delay = (bookingDepositRetryAfter(data.retryAfter) || 5) * 1000;
            }
        } catch (error) {
            if (!active()) return;
            onError(error.message || STATUS_MESSAGE);
            if (TRANSIENT_STATUSES.has(error.status) || error instanceof TypeError) {
                delay = (bookingDepositRetryAfter(error.retryAfter) || (error.status === 429 ? 60 : 10)) * 1000;
            }
        } finally {
            if (active()) onChecking(false);
        }
        if (!active()) return;
        if (delay !== null && attempts < maxAttempts) timer = schedule(poll, delay);
        else stop();
    }
    void poll();
    return stop;
}
