"use client";
import { useEffect, useState } from "react";
import PopUpEditableContent from "./PopUpEditableContent";
import { POPUP_COLORS } from "@/app/lib/popupConfig";

export default function AdminPopupSettings({ user }) {
    const [config, setConfig] = useState(null);
    const [savedEnabled, setSavedEnabled] = useState(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            try {
                const token = await user.getIdToken();
                const response = await fetch("/api/admin/popup", { headers: { Authorization: "Bearer " + token }, cache: "no-store", signal: controller.signal });
                const data = await response.json();
                if (!response.ok) throw new Error(data.error);
                if (!controller.signal.aborted) { setConfig(data); setSavedEnabled(data.enabled); }
            } catch (err) { if (!controller.signal.aborted) setError(err.message || "No se pudo cargar el popup."); }
        }
        load();
        return () => controller.abort();
    }, [user]);
    function change(field, value) { setConfig(current => ({ ...current, [field]: value })); setSuccess(""); }
    async function save(event) {
        event.preventDefault(); setSaving(true); setError(""); setSuccess("");
        try {
            const token = await user.getIdToken();
            const response = await fetch("/api/admin/popup", { method: "PUT", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(config) });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error);
            setConfig(data); setSavedEnabled(data.enabled); setSuccess("Configuración guardada.");
        } catch (err) { setError(err.message || "No se pudo guardar el popup."); }
        finally { setSaving(false); }
    }
    return <section id="adminPopupSettings">
        <header className="adminPopupHeader">
            <div><span className="adminPopupEyebrow">CONTENIDO DEL SITIO</span><h1>Popup promocional</h1><p>Personalizá la promoción que ven tus visitantes.</p></div>
            {config && <div className="adminPopupHeaderActions"><span className={"adminPopupStatus " + (savedEnabled ? "isActive" : "")}>{savedEnabled ? "Activado" : "Desactivado"}</span><button className="adminPopupSave" type="submit" form="adminPopupForm" disabled={saving}>{saving ? "Guardando..." : "Guardar cambios"}</button></div>}
        </header>
        {error && <p className="adminPopupNotice isError" role="alert">{error}</p>}
        {success && <p className="adminPopupNotice isSuccess" role="status">{success}</p>}
        {!config && !error && <p className="adminPopupNotice">Cargando configuración...</p>}
        {config && <form id="adminPopupForm" onSubmit={save}>
            <fieldset disabled={saving}>
                <legend className="adminPopupVisuallyHidden">Configuración del popup promocional</legend>
                <div className="adminPopupGrid">
                    <div className="adminPopupEditor">
                        <div className="adminPopupCardHeading"><h2>Configuración</h2><p>Editá el contenido y elegí cuándo mostrarlo.</p></div>
                        <label className="adminPopupToggle">
                            <span><strong>Mostrar popup</strong><small>Se muestra en cada visita al sitio.</small></span>
                            <input type="checkbox" role="switch" checked={config.enabled} onChange={event => change("enabled", event.target.checked)} />
                        </label>
                        <label className="adminPopupField"><span>Título</span><input required maxLength={160} value={config.title} onChange={event => change("title", event.target.value)} /></label>
                        <label className="adminPopupField"><span>Subtítulo</span><textarea required maxLength={400} value={config.subtitle} onChange={event => change("subtitle", event.target.value)} /></label>
                        <label className="adminPopupField"><span>Código de descuento</span><input className="adminPopupCodeInput" required maxLength={60} value={config.code} onChange={event => change("code", event.target.value)} /></label>
                        <div className="adminPopupColorField"><span id="adminPopupColorLabel">Color del popup</span><div className="adminPopupColors" role="group" aria-labelledby="adminPopupColorLabel">
                            {[["blue", "Azul"], ["violet", "Violeta"], ["green", "Verde"]].map(([value, label]) => <button key={value} type="button" className={"adminPopupColor " + (config.color === value ? "isSelected" : "")} aria-pressed={config.color === value} onClick={() => change("color", value)}><span className={"adminPopupSwatch " + POPUP_COLORS[value]} aria-hidden="true" />{label}<span className="adminPopupColorCheck" aria-hidden="true">{config.color === value ? "✓" : ""}</span></button>)}
                        </div></div>
                    </div>
                    <div className="adminPopupPreviewCard">
                        <div className="adminPopupCardHeading"><h2>Vista previa</h2><p>Los cambios se publican al guardar.</p></div>
                        <div className="adminPopupPreviewStage" inert><PopUpEditableContent config={config} /></div>
                    </div>
                </div>
            </fieldset>
        </form>}
    </section>;
}
