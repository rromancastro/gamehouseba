import {DashboardCard} from '@/app/dashboard/components';
import {money,number} from '../data/dashboard';

const dateLabel=date=>new Date(date+'T12:00:00Z').toLocaleDateString('es-AR',{weekday:'long',day:'numeric',month:'long',timeZone:'America/Argentina/Buenos_Aires'});

export function SummaryDayPicker({data,days,onChange}) {
  return <label className="summary-day-picker">Día del mes
      <select value={data.date} onChange={event=>onChange(event.target.value)}>
        {days.map(day=><option key={day.date} value={day.date}>{dateLabel(day.date)}</option>)}
      </select>
    </label>;
}

export function DashboardDailySummary({data,canViewBilling=true}) {
  return <DashboardCard className="daily-summary">
    {!data.hasData ? <p role="status">Todavía no hay una importación completa para este día.</p> : <>
      <div className="mini-stats">
        {[
          ['Reservas del día',number(data.reservations)],
          ['Canceladas',number(data.canceled)],
          ...(canViewBilling ? [['Facturación de las reservas',money(data.revenue)]] : []),
        ].map(([label,value])=><div key={label}><p>{label}</p><div className="medium-value">{value}</div></div>)}
      </div>
      <div className="table-scroll">
        <table aria-label={'Resumen del '+dateLabel(data.date)}>
          <thead><tr><th>Sala</th><th>Reservas</th><th title="Reservas creadas el día seleccionado, para cualquier fecha">Ventas</th>{canViewBilling && <th>Facturación</th>}<th>Pax promedio</th></tr></thead>
          <tbody>
            {[...data.rooms].sort((a,b)=>b.reservations-a.reservations).map(room=><tr key={room.id}>
              <td><i className={'dot '+(room.site==='Palermo'?'red':'teal')} />{room.name}</td>
              <td>{number(room.reservations)}</td><td>{number(room.sold)}</td>{canViewBilling && <td>{money(room.revenue)}</td>}<td>{number(room.pax)}</td>
            </tr>)}
            <tr className="total-row"><td>Total</td><td>{number(data.reservations)}</td><td>{number(data.soldToday)}</td>{canViewBilling && <td>{money(data.revenue)}</td>}<td>{number(data.pax)}</td></tr>
          </tbody>
        </table>
      </div>
    </>}
  </DashboardCard>;
}
