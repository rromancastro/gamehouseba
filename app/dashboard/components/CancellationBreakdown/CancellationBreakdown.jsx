import './cancellationBreakdown.scss';

const categories=[['noShow','No show (<24 h)'],['early','Canceló con ≥24 h'],['rescheduled','Reprogramaciones']];
const weekdays=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];

export function CancellationBreakdown({data,total}) {
  const net=total-(data.recovered??0);
  const renderCategory=([key,label])=>{
      const value=data[key]??0;
      const days=weekdays.map(label=>({label,value:0}));
      for(const day of data.byDay??[]) {
        const weekday=(new Date(day.date+'T12:00:00Z').getUTCDay()+6)%7;
        days[weekday].value+=day[key]??0;
      }
      return <details key={key}>
        <summary title={key==='recovered'?'Turnos recuperados por día de la semana del turno; pueden coincidir con otras categorías.':'Agrupado por día de la semana del turno cancelado.'}>
          <span>{label}</span><b className={key==='recovered'?'positive':undefined}>{value.toLocaleString('es-AR')} ({total?Math.round(value/total*100):0}%)</b>
        </summary>
        <div className="cancellation-days">
          <p>Por día de la semana del turno cancelado · % de esta categoría</p>
          {days.some(day=>day.value>0)?days.map(day=><div key={day.label}><span>{day.label}</span><b>{day.value.toLocaleString('es-AR')} ({value?Math.round(day.value/value*100):0}%)</b></div>):<p>No hay cancelaciones en esta categoría.</p>}
        </div>
      </details>;
  };
  return <div className="cancellation-breakdown">
    {renderCategory(['recovered','Recuperadas'])}
    <div className="cancellation-net" title="Reservas canceladas menos turnos recuperados.">
      <span>Neto</span><b className={net>0?'negative':undefined}>{net.toLocaleString('es-AR')}</b>
    </div>
    <hr />
    {categories.map(renderCategory)}
  </div>;
}
