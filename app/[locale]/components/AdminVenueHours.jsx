"use client";

import {useEffect, useState} from 'react';
import {HOURS_DAY_KEYS, validateVenueHours, VENUE_KEYS} from '@/app/lib/venueHoursModel.mjs';
import {venueDays, venues} from '@/app/lib/venueDetails';
import styles from './AdminVenueHours.module.scss';

export default function AdminVenueHours({user}) {
  const [hours, setHours] = useState(null);
  const [venue, setVenue] = useState('recoleta');
  const [day, setDay] = useState(0);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      const token = await user.getIdToken();
      const response = await fetch('/api/admin/venue-hours', {
        headers: {Authorization: `Bearer ${token}`}, cache: 'no-store', signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      setHours(validateVenueHours(data.hours));
      setError('');
    })().catch(cause => { if (!controller.signal.aborted) setError(cause.message || 'No se pudieron cargar los horarios.'); });
    return () => controller.abort();
  }, [user, reload]);
  const changeTime = (index, value) => {
    setHours(current => ({...current, [venue]: current[venue].map((row, rowIndex) => rowIndex === day ? row.map((time, timeIndex) => timeIndex === index ? value : time) : row)}));
    setSuccess('');
  };
  const save = async event => {
    event.preventDefault();
    setError('');
    setSuccess('');
    let config;
    try { config = validateVenueHours(hours); }
    catch { setError('Completá todos los horarios. El último turno debe ser posterior al primero.'); return; }
    setSaving(true);
    try {
      const token = await user.getIdToken();
      const response = await fetch('/api/admin/venue-hours', {
        method: 'PUT', headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'}, body: JSON.stringify(config),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      setHours(validateVenueHours(data.hours));
      window.dispatchEvent(new Event('venue-hours-updated'));
      setSuccess('Horarios guardados. Ya se muestran en todo el sitio.');
    } catch (cause) { setError(cause.message || 'No se pudieron guardar los horarios.'); }
    finally { setSaving(false); }
  };
  return <section className={styles.panel}>
    <h1>Horarios de las sedes</h1>
    <p>Configurá el primer y el último turno que se puede reservar. Estos horarios se muestran en las FAQ, las páginas de las sedes y el pie de página.</p>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {success && <p role="status" className={styles.success}>{success}</p>}
    {!hours && (error ? <button type="button" onClick={() => {setError(''); setReload(value => value + 1);}}>Reintentar</button> : <p role="status">Cargando horarios…</p>)}
    {hours && <form onSubmit={save}><fieldset disabled={saving}>
      <legend>Editar horarios por sede y día</legend>
      <div className={styles.fields}>
        <label>Sede<select value={venue} onChange={event => setVenue(event.target.value)}>{VENUE_KEYS.map(key => <option key={key} value={key}>{venues[key].name}</option>)}</select></label>
        <label>Días<select value={day} onChange={event => setDay(Number(event.target.value))}>{HOURS_DAY_KEYS.map((key, index) => <option key={key} value={index}>{venueDays.es[index]}</option>)}</select></label>
        <label>Primer turno<input type="time" required value={hours[venue][day][0]} onChange={event => changeTime(0, event.target.value)} /></label>
        <label>Último turno<input type="time" required value={hours[venue][day][1]} onChange={event => changeTime(1, event.target.value)} /></label>
      </div>
      <div className={styles.preview}><table><caption>Horarios a publicar</caption>
        <thead><tr><th scope="col">Día</th>{VENUE_KEYS.map(key => <th scope="col" key={key}>{venues[key].name}</th>)}</tr></thead>
        <tbody>{HOURS_DAY_KEYS.map((key, index) => <tr key={key}><th scope="row">{venueDays.es[index]}</th>{VENUE_KEYS.map(site => <td key={site}>{hours[site][index].join('–')}</td>)}</tr>)}</tbody>
      </table></div>
      <button className={styles.save} type="submit">{saving ? 'Guardando…' : 'Guardar horarios'}</button>
    </fieldset></form>}
  </section>;
}
