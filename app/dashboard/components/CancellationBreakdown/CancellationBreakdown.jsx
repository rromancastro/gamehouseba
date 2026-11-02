import './cancellationBreakdown.scss';

const categories=[['noShow','No show (<24 h)'],['early','Canceló con ≥24 h'],['rescheduled','Reprogramaciones'],['recovered','Recuperadas']];
const dayLabel=date=>new Date(date+'T12:00:00Z').toLocaleDateString('es-AR',{weekday:'short',day:'numeric',month:'long',timeZone:'America/Argentina/Buenos_Aires'});

export function CancellationBreakdown({data,total}) {
  return <div className="cancellation-breakdown">
    {categories.map(([key,label])=>{
      const value=data[key]??0;
      const days=(data.byDay??[]).filter(day=>day[key]>0);
      return <details key={key}>
        <summary title={key==='recovered'?'Turnos recuperados; pueden coincidir con otras categorías.':'Agrupado por fecha del turno cancelado.'}>
          <span>{label}</span><b className={key==='recovered'?'positive':undefined}>{value.toLocaleString('es-AR')} ({total?Math.round(value/total*100):0}%)</b>
        </summary>
        <div className="cancellation-days">
          <p>Por fecha del turno cancelado</p>
          {days.length?days.map(day=><div key={day.date}><span>{dayLabel(day.date)}</span><b>{day[key]}</b></div>):<p>No hay cancelaciones en esta categoría.</p>}
        </div>
      </details>;
    })}
  </div>;
}
