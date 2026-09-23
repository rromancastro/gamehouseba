"use client";

import { useRef, useState } from "react";
import styles from "./BookingPhoneEditor.module.css";

export default function BookingPhoneEditor({ bookingNumber, phone, user, canResend, sending, onSaved }) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState("");
    const [busy, setBusy] = useState("");
    const [feedback, setFeedback] = useState("");
    const [error, setError] = useState("");
    const inFlight = useRef(false);

    const submit = async (action) => {
        if (inFlight.current) return;
        inFlight.current = true;
        setBusy(action);
        setError("");
        setFeedback("");
        try {
            const token = await user.getIdToken();
            const response = await fetch("/api/admin/booking-phone", {
                method: action === "save" ? "PATCH" : "POST",
                headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                body: JSON.stringify({ bookingNumber, ...(action === "save" ? { phone: draft } : {}) }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || "No se pudo completar la operación.");
            if (action === "save") {
                onSaved(result.phone);
                setEditing(false);
                setFeedback("Teléfono guardado. Ya podés reenviar WhatsApp.");
            } else {
                setFeedback("WhatsApp enviado. La entrega se informa en el estado de la reserva.");
            }
        } catch (err) {
            setError(err.message || "No se pudo completar la operación.");
        } finally {
            inFlight.current = false;
            setBusy("");
        }
    };

    return (
        <div className={styles.phone} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
            {editing ? <>
                <label>
                    Teléfono con código de país
                    <input type="tel" autoComplete="tel" maxLength={40} value={draft} disabled={Boolean(busy)}
                        placeholder="+54 9 11 1234 5678" onChange={(event) => setDraft(event.target.value)} />
                </label>
                <small>Se guarda para esta reserva en el panel y sus envíos de WhatsApp.</small>
                <div className={styles.actions}>
                    <button type="button" disabled={Boolean(busy) || sending || !draft.trim()} onClick={() => submit("save")}>
                        {busy === "save" ? "Guardando…" : "Guardar teléfono"}
                    </button>
                    <button type="button" disabled={Boolean(busy)} onClick={() => { setEditing(false); setError(""); }}>Cancelar</button>
                </div>
            </> : <>
                <span>Tel: {phone || "Sin teléfono"}</span>
                <div className={styles.actions}>
                    <button type="button" disabled={Boolean(busy) || sending} onClick={() => {
                        setDraft(phone || ""); setEditing(true); setError(""); setFeedback("");
                    }}>Editar teléfono</button>
                    {canResend && <button type="button" disabled={Boolean(busy) || sending || !phone} onClick={() => submit("send")}>
                        {busy === "send" ? "Enviando…" : "Reenviar WhatsApp"}
                    </button>}
                </div>
            </>}
            {feedback && <small role="status">{feedback}</small>}
            {error && <small className={styles.error} role="alert">{error}</small>}
        </div>
    );
}
