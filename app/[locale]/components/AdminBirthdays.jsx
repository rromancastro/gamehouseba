"use client";

import {useEffect, useState} from 'react';
import {BIRTHDAY_PACKS, BIRTHDAY_MAPS, validateBirthdayConfig} from '@/app/lib/birthdayModel.mjs';
import styles from './AdminBirthdays.module.scss';

export default function AdminBirthdays({user}) {
  const [state, setState] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      const token = await user.getIdToken();
      const response = await fetch('/api/admin/birthdays', {headers: {Authorization: `Bearer ${token}`}, cache: 'no-store', signal: controller.signal});
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      setState({config: result.config, version: result.version});
      setHistory(result.history);
      setError('');
    })().catch(cause => { if (!controller.signal.aborted) setError(cause.message || 'No se pudo cargar la configuración.'); });
    return () => controller.abort();
  }, [user, reload]);
  const change = update => { setState(current => ({...current, config: update(current.config)})); setSuccess(''); };
  const changeReview = (id, field, value) => change(config => ({...config, reviews: config.reviews.map(review => review.id === id ? {...review, [field]: value} : review)}));
  async function save(event) {
    event.preventDefault(); setSaving(true); setError(''); setSuccess('');
    try {
      const config = validateBirthdayConfig(state.config);
      const token = await user.getIdToken();
      const response = await fetch('/api/admin/birthdays', {method: 'PUT', headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'}, body: JSON.stringify({config, version: state.version})});
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      setState({config: result.config, version: result.version}); setHistory(result.history);
      setSuccess('Cambios guardados. Los precios y el destacado ya están actualizados en la página.');
    } catch (cause) { setError(cause.message || 'No se pudo guardar.'); }
    finally { setSaving(false); }
  }
  return <section className={styles.panel}>
    <header><div><span>CONTENIDO DEL SITIO</span><h1>Cumpleaños</h1><p>Precios por chico, pack destacado y reseñas de Google.</p></div>
      <button type="button" disabled={saving} onClick={() => setReload(value => value + 1)}>Recargar datos</button>
    </header>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {success && <p className={styles.success} role="status">{success}</p>}
    {!state && !error && <p>Cargando Cumpleaños…</p>}
    {state && <form onSubmit={save}><fieldset disabled={saving}>
      <legend>Configuración de cumpleaños</legend>
      <h2>Packs</h2><p>El “desde” del header usa siempre el precio más bajo. Valores en pesos argentinos por chico.</p>
      <div className={styles.prices}>{BIRTHDAY_PACKS.map(pack => <label key={pack}>Cumple {pack}
        <input type="number" min="1" max="10000000" step="1" required value={state.config.prices[pack]} onChange={event => change(config => ({...config, prices: {...config.prices, [pack]: Number(event.target.value)}}))} />
      </label>)}</div>
      <label>Pack con “Más elegido”<select value={state.config.featured} onChange={event => change(config => ({...config, featured: event.target.value}))}>
        {BIRTHDAY_PACKS.map(pack => <option value={pack} key={pack}>Cumple {pack}</option>)}
      </select></label>
      <h2>Sello de Google</h2>
      <p>Estos datos se actualizan manualmente. La cantidad se muestra siempre con “+”.</p>
      <div className={styles.prices}>
        <label>Promedio de estrellas<input type="number" min="0" max="5" step="0.1" required value={state.config.googleSummary.rating}
          onChange={event => change(config => ({...config, googleSummary: {...config.googleSummary, rating: Number(event.target.value)}}))} /></label>
        <label>Cantidad de opiniones<input type="number" min="0" max="1000000000" step="1" required value={state.config.googleSummary.count}
          onChange={event => change(config => ({...config, googleSummary: {...config.googleSummary, count: Number(event.target.value)}}))} /></label>
      </div>
      <h2>Reseñas ({state.config.reviews.length}/12)</h2>
      <p>Copiá el texto original de Google y el enlace de la reseña. La fecha es opcional para las reseñas actuales.</p>
      {state.config.reviews.map((review, index) => <article className={styles.review} key={review.id}>
        <div className={styles.row}><h3>Reseña {index + 1}</h3><button type="button" disabled={state.config.reviews.length === 1} onClick={() => change(config => ({...config, reviews: config.reviews.filter(item => item.id !== review.id)}))}>Quitar reseña</button></div>
        <div className={styles.prices}>
          <label>Nombre<input required maxLength={160} value={review.name} onChange={event => changeReview(review.id, 'name', event.target.value)} /></label>
          <label>Fecha<input type="date" value={review.date} onChange={event => changeReview(review.id, 'date', event.target.value)} /></label>
          <label>Estrellas<select value={review.stars} onChange={event => changeReview(review.id, 'stars', Number(event.target.value))}>{[1, 2, 3, 4, 5].map(value => <option key={value} value={value}>{value}</option>)}</select></label>
        </div>
        <label>Texto original<textarea required maxLength={5000} rows={4} value={review.text} onChange={event => changeReview(review.id, 'text', event.target.value)} /></label>
        <label>Enlace de Google Maps<input type="url" required maxLength={1000} value={review.url} onChange={event => changeReview(review.id, 'url', event.target.value)} /></label>
      </article>)}
      <div className={styles.row}><button type="button" disabled={state.config.reviews.length >= 12} onClick={() => change(config => ({...config, reviews: [...config.reviews, {id: crypto.randomUUID(), name: '', date: '', stars: 5, text: '', url: BIRTHDAY_MAPS, description: '', time: '', status: ''}]}))}>Agregar reseña</button>
        <button className={styles.save} type="submit">{saving ? 'Guardando…' : 'Guardar cambios'}</button></div>
    </fieldset></form>}
    <h2>Historial de cambios</h2><p>Se muestran los últimos 50 cambios. El registro completo se conserva en la base de datos.</p>
    {!history.length && <p>Todavía no hay cambios registrados.</p>}
    {history.map(entry => <details className={styles.audit} key={entry.id}><summary>
      {new Intl.DateTimeFormat('es-AR', {dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Buenos_Aires'}).format(new Date(entry.at))} · {entry.actor.email}
    </summary><ul>{entry.changes.map(item => <li key={item.field}>
      {item.field === 'reviews' ? <><strong>Reseñas</strong><div className={styles.comparison}>{['before', 'after'].map(side => <div key={side}><h4>{side === 'before' ? 'Antes' : 'Después'}</h4>{item[side].map(review => <p key={review.id}>{review.name} · {review.stars}★ · {review.date}<br />{review.text}<br /><a href={review.url} target="_blank" rel="noopener noreferrer">Google Maps</a></p>)}</div>)}</div></>
        : <>{item.field}: <del>{String(item.before)}</del> → <strong>{String(item.after)}</strong></>}
    </li>)}</ul></details>)}
  </section>;
}
