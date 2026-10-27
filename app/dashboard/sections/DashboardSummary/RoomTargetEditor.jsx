'use client';
import {startTransition,useState} from 'react';
import {useRouter} from 'next/navigation';
import {saveRoomTarget} from '@/app/dashboard/actions';

export function RoomTargetEditor({target}) {
  const [editing,setEditing] = useState(false);
  const [value,setValue] = useState(String(target));
  const [pending,setPending] = useState(false);
  const [error,setError] = useState('');
  const router = useRouter();
  async function submit() {
    setPending(true);setError('');
    try {
      const result = await saveRoomTarget(Number(value));
      if(result.error) setError(result.error);
      else {setEditing(false);router.refresh();}
    } catch {setError('No se pudo guardar el objetivo. Intentá nuevamente.');}
    finally {setPending(false);}
  }
  return editing ? <form className="room-target-editor" onSubmit={event=>{event.preventDefault();startTransition(()=>submit());}}>
    <label>Objetivo mensual por sala
      <input type="number" min="1" max="100000" step="1" required value={value} onChange={e=>setValue(e.target.value)} disabled={pending} autoFocus />
    </label>
    <button disabled={pending} type="submit">{pending?'Guardando…':'Guardar'}</button>
    <button disabled={pending} type="button" onClick={()=>setEditing(false)}>Cancelar</button>
    {error && <p role="alert">{error}</p>}
  </form> : <button className="edit-room-target" type="button" onClick={()=>{setValue(String(target));setError('');setEditing(true);}}>Editar objetivo</button>;
}
