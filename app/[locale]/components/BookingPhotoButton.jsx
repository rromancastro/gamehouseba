"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FaCheck } from "react-icons/fa";
import { BiSolidError } from "react-icons/bi";
import { BARBER_PHOTO_MESSAGE, isBarberPhotoBooking } from "@/app/lib/bookingPhotoMessage";

const message = "Hola! 👋🏽\n¡Gracias por elegir Game House! Esperamos que hayas disfrutado tu experiencia.\n📸 Si te gustó, recomiéndanos aquí: https://maps.app.goo.gl/BtjQQ7SMMPuTfBPe8 ¡Tu opinión es valiosa y nos ayuda a mejorar!\n¡Gracias! Te esperamos la próxima. 🙌🏽";

export default function BookingPhotoButton({ user, booking, bookingNumber, customerName, phone, cancelled, status, onSent }) {
    const input = useRef(null);
    const dialog = useRef(null);
    const sending = useRef(false);
    const [photo, setPhoto] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const delivered = ["delivered", "read"].includes(status?.deliveryStatus);
    const failed = status?.status === "error" || status?.deliveryStatus === "failed";
    const blocked = Boolean(status?.status && !failed);
    const label = delivered ? "Foto entregada" : status?.deliveryStatus === "failed" ? "Foto no entregada"
        : status?.status === "sent" ? "Foto enviada" : status?.status === "sending" ? "Enviando foto…"
            : status?.status === "unknown" ? "Envío por verificar" : failed ? "Error al enviar foto" : "";

    useEffect(() => {
        if (!photo) return;
        const previousBodyOverflow = document.body.style.overflow;
        const previousRootOverflow = document.documentElement.style.overflow;
        document.body.style.overflow = "hidden";
        document.documentElement.style.overflow = "hidden";
        dialog.current?.showModal();
        return () => {
            document.body.style.overflow = previousBodyOverflow;
            document.documentElement.style.overflow = previousRootOverflow;
            URL.revokeObjectURL(photo.url);
        };
    }, [photo]);

    const selectPhoto = (event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        setError("");
        if (!["image/jpeg", "image/png"].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) {
            setError("Elegí una foto JPG o PNG de hasta 5 MB.");
            return;
        }
        setPhoto({ file, url: URL.createObjectURL(file) });
    };

    const send = async () => {
        if (sending.current || !photo || blocked) return;
        sending.current = true;
        setBusy(true);
        setError("");
        try {
            const form = new FormData();
            form.set("bookingNumber", bookingNumber);
            form.set("photo", photo.file);
            const token = await user.getIdToken();
            const response = await fetch("/api/admin/whatsapp-photos", {
                method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form,
            });
            if (response.status === 413) {
                throw new Error("El servidor rechazó la foto por su tamaño (HTTP 413). Hay que aumentar el límite de subida del deploy; mientras tanto, probá con una foto de menos de 1 MB.");
            }
            const payload = await response.json().catch(() => null);
            if (!payload || typeof payload !== "object") {
                throw new Error(`El servidor devolvió una respuesta inesperada (HTTP ${response.status}). Revisá el estado de la reserva antes de volver a enviar.`);
            }
            if (!response.ok) throw new Error(payload.error || "No se pudo enviar la foto.");
            if (payload.status !== "sent" || !payload.messageId) {
                throw new Error("No se pudo confirmar el envío. Revisá el estado de la reserva antes de volver a enviar.");
            }
            onSent(payload);
            setPhoto(null);
        } catch (sendError) {
            setError(sendError.message || "No se pudo confirmar el envío. Revisá el estado de la reserva.");
        } finally {
            sending.current = false;
            setBusy(false);
        }
    };

    return (
        <span className="bookingPhotoAction" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
            <input ref={input} type="file" accept="image/jpeg,image/png" hidden onChange={selectPhoto} />
            <button type="button" className="bookingPhotoAdd" aria-label={`Agregar foto para ${customerName}`}
                title={cancelled ? "Reserva cancelada" : !phone ? "La reserva no tiene teléfono" : "Enviar foto por WhatsApp"}
                disabled={cancelled || !phone || blocked || busy} onClick={() => input.current?.click()}>+</button>
            {label && <small role="status" title={status?.lastError || ""}>
                {failed ? <BiSolidError aria-hidden="true" /> : (delivered || status?.status === "sent") ? <FaCheck aria-hidden="true" /> : null}{" "}
                {label}
            </small>}
            {!photo && (error || status?.lastError) && <small role="alert"><BiSolidError aria-hidden="true" /> {error || status.lastError}</small>}
            {photo && createPortal(
                <dialog ref={dialog} className="bookingPhotoDialog" data-lenis-prevent aria-labelledby={`photo-title-${bookingNumber}`}
                    onCancel={(event) => { event.preventDefault(); if (!sending.current) setPhoto(null); }}>
                    <h2 id={`photo-title-${bookingNumber}`}>Enviar foto por WhatsApp</h2>
                    <p>{customerName} · {phone}</p>
                    {/* A local object URL previews the selected file without uploading it. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.url} alt="Foto seleccionada para esta reserva" />
                    <p className="bookingPhotoMessage">{isBarberPhotoBooking(booking) ? BARBER_PHOTO_MESSAGE : message}</p>
                    {(error || status?.lastError) && <p role="alert"><BiSolidError aria-hidden="true" /> {error || status.lastError}</p>}
                    <div className="bookingPhotoDialogActions">
                        <button type="button" disabled={busy} onClick={() => setPhoto(null)}>Cancelar</button>
                        <button type="button" disabled={busy || blocked} onClick={() => input.current?.click()}>Cambiar foto</button>
                        <button type="button" disabled={busy || blocked} onClick={send}>{busy ? "Enviando…" : "Enviar por WhatsApp"}</button>
                    </div>
                </dialog>, document.body,
            )}
        </span>
    );
}
