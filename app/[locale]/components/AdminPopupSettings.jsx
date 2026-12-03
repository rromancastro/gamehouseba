"use client";
import { useEffect, useState } from "react";
import PopUpEditableContent from "./PopUpEditableContent";
import { POPUP_COLORS, popupDateTimeInput, popupDateTimeValue, validatePopupConfig } from "@/app/lib/popupConfig";

export default function AdminPopupSettings({ user }) {
    const [settings, setSettings] = useState(null);
    const [selectedVariant, setSelectedVariant] = useState(0);
    const config = settings?.variants?.[selectedVariant];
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
                if (!controller.signal.aborted) setSettings(validatePopupConfig(data));
            } catch (err) { if (!controller.signal.aborted) setError(err.message || "No se pudo cargar el popup."); }
        }
        load();
        return () => controller.abort();
    }, [user]);
    function change(field, value) {
        setSettings(current => ({ ...current, variants: current.variants.map((variant, index) => index === selectedVariant ? { ...variant, [field]: value } : variant) }));
        setSuccess("");
    }
    async function save(event) {
        event.preventDefault(); setSaving(true); setError(""); setSuccess("");
        try {
            const token = await user.getIdToken();
            const response = await fetch("/api/admin/popup", { method: "PUT", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(settings) });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error);
            setSettings(validatePopupConfig(data)); setSuccess("Las dos variantes se guardaron correctamente.");
        } catch (err) { setError(err.message || "No se pudo guardar el popup."); }
        finally { setSaving(false); }
    }
    return <section id="adminPopupSettings">
        <header className="adminPopupHeader">
            <div><span className="adminPopupEyebrow">CONTENIDO DEL SITIO</span><h1>Popup promocional</h1><p>Dejá listas dos promociones y programá cuándo mostrar cada una.</p></div>
            {config && <div className="adminPopupHeaderActions"><button className="adminPopupSave" type="submit" form="adminPopupForm" disabled={saving}>{saving ? "Guardando..." : "Guardar ambas variantes"}</button></div>}
        </header>
        {error && <p className="adminPopupNotice isError" role="alert">{error}</p>}
        {success && <p className="adminPopupNotice isSuccess" role="status">{success}</p>}
        {!config && !error && <p className="adminPopupNotice">Cargando configuración...</p>}
        {config && <form id="adminPopupForm" onSubmit={save}>
            <fieldset disabled={saving}>
                <legend className="adminPopupVisuallyHidden">Configuración del popup promocional</legend>
                <div className="adminPopupVariants" role="group" aria-label="Elegir variante para editar">
                    {settings.variants.map((variant, index) => <button key={index} type="button" aria-pressed={selectedVariant === index} className={selectedVariant === index ? "isSelected" : ""} onClick={() => setSelectedVariant(index)}><strong>Variante {index + 1}</strong><small>{!variant.enabled ? "Desactivada" : variant.startsAt || variant.endsAt ? "Con programación" : "Habilitada sin fechas"}</small></button>)}
                </div>
                <p className="adminPopupScheduleHelp">Se muestra una sola variante por visita. Si las fechas coinciden, tiene prioridad la variante 1. Guardar publica la configuración de ambas.</p>
                <div className="adminPopupGrid">
                    <div className="adminPopupEditor">
                        <div className="adminPopupCardHeading"><h2>Configuración</h2><p>Editá el contenido y elegí cuándo mostrarlo.</p></div>
                        <label className="adminPopupToggle">
                            <span><strong>Habilitar variante {selectedVariant + 1}</strong><small>Se muestra en cada visita durante las fechas elegidas.</small></span>
                            <input type="checkbox" role="switch" checked={config.enabled} onChange={event => change("enabled", event.target.checked)} />
                        </label>
                        <div className="adminPopupSchedule">
                            <label className="adminPopupField"><span>Fecha y hora de activación</span><input type="datetime-local" value={popupDateTimeInput(config.startsAt)} onChange={event => change("startsAt", popupDateTimeValue(event.target.value))} /></label>
                            <label className="adminPopupField"><span>Fecha y hora de desactivación</span><input type="datetime-local" value={popupDateTimeInput(config.endsAt)} onChange={event => change("endsAt", popupDateTimeValue(event.target.value))} /></label>
                        </div>
                        <p className="adminPopupScheduleHelp">Hora de Buenos Aires (UTC−3). Sin fecha de activación, comienza al guardar; sin fecha de desactivación, no vence. La variante debe estar habilitada.</p>
                        <label className="adminPopupField"><span>Mostrar después de (segundos)</span><input type="number" required min={0} max={3600} step={1} value={config.delaySeconds} onChange={event => change("delaySeconds", event.target.value === "" ? "" : Number(event.target.value))} /><small>Desde la carga del popup en cada visita. Usá 0 para mostrarlo de inmediato.</small></label>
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
