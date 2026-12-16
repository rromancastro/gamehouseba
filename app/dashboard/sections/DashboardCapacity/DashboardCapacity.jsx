import {DashboardCard} from '@/app/dashboard/components';
import {number,pct} from '../data/dashboard';
import './dashboardCapacity.scss';
const days=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
const tone=rate=>rate==null?'unknown':rate>=50?'good':rate>=30?'medium':'low';
function Cell({value,complete=true}) {
  return <td className={'capacity-cell '+tone(complete?value.rate:null)} title={complete?`${value.reserved} reservados / ${value.open} abiertos · ${value.blocked} bloqueados`:'Cobertura incompleta'}>
    <strong>{pct(complete?value.rate:null)}</strong>
    {complete&&<small>{value.reserved}/{value.open} abiertos · {value.blocked} bloqueados</small>}
  </td>;
}
function Band({value}) {return value?<div className={'capacity-band '+tone(value.rate)}><strong>{value.label} · {pct(value.rate)}</strong><small>{value.reserved} de {value.open} reservados</small></div>:<span>Sin datos suficientes</span>;}
function OccupancyOverview({monthly,throughToday}) {
  const totals=monthly?.totals||{};
  const complete=monthly?.complete===true;
  const value=key=>number(complete?totals[key]:null);
  const reservedShare=complete&&totals.open>0?totals.reserved/totals.open*100:0;
  const openShare=complete&&totals.total>0?totals.open/totals.total*100:0;
  const blockedShare=complete&&totals.total>0?Math.round(totals.blocked/totals.total*100):null;
  return <DashboardCard className="occupancy-overview">
    <h3>OCUPACIÓN REAL</h3>
    <div className="occupancy-overview__rate">{pct(complete?totals.rate:null)}</div>
    <p className="occupancy-overview__description"><strong>{value('reserved')} reservas</strong> de <b>{value('open')}</b> turnos abiertos</p>
    <div className="occupancy-overview__bar" role="img" aria-label={complete?`${value('reserved')} reservados y ${value('free')} libres en el mes completo`:'Capacidad del mes pendiente de completar'}>
      {complete&&<><i className="occupancy-overview__reserved" style={{width:reservedShare+'%'}}/><i className="occupancy-overview__free" style={{width:(100-reservedShare)+'%'}}/></>}
    </div>
    <div className="occupancy-overview__legend"><span><i className="occupancy-overview__reserved"/>Reservados <b>{value('reserved')}</b></span><span><i className="occupancy-overview__free"/>Libres <b>{value('free')}</b></span></div>
    <div className="occupancy-overview__capacity">
      <h4>CAPACIDAD DEL MES</h4>
      <p><b>{value('open')} abiertos</b> de <b>{value('total')}</b> turnos totales</p>
      <div className="occupancy-overview__bar" role="img" aria-label={complete?`${value('open')} abiertos y ${value('blocked')} bloqueados en el mes completo`:'Capacidad del mes pendiente de completar'}>
        {complete&&<><i className="occupancy-overview__open" style={{width:openShare+'%'}}/><i className="occupancy-overview__blocked" style={{width:(100-openShare)+'%'}}/></>}
      </div>
      <div className="occupancy-overview__legend"><span><i className="occupancy-overview__open"/>Abiertos <b>{value('open')}</b></span><span><i className="occupancy-overview__blocked"/>Bloqueados <b>{value('blocked')}</b>{blockedShare!=null&&<small> · {blockedShare}%</small>}</span></div>
    </div>
    {!complete&&<p className="occupancy-overview__pending" role="status">Faltan datos para completar la capacidad del mes.</p>}
    <div className="occupancy-overview__today"><span>Ocupación real hasta hoy</span><b>{pct(throughToday.rate)}</b><small>Incluye todos los horarios de hoy.</small></div>
  </DashboardCard>;
}
export function DashboardCapacity({data,monthLabel}) {
  if(!data)return null;
  const {totals,complete}=data;
  const value=key=>number(complete?totals[key]:null);
  const date=value=>value.split('-').reverse().join('/');
  return <section id="ocupacion" className="dashboard-capacity">
    <div className="section-heading"><h2>Ocupación y capacidad <small>{monthLabel} · {date(data.from)} al {date(data.to)}</small></h2></div>
    <p>Incluye todos los horarios del último día. Ocupación = turnos reservados ÷ turnos abiertos. Las reservas activas con ausencia también consumen capacidad.</p>
    {!complete&&<p role="status" className="capacity-warning">Cobertura incompleta: faltan capturas de horarios o reservas. Las salas sin cobertura no muestran porcentajes ni recomendaciones.</p>}
    <div className="capacity-top">
      <OccupancyOverview monthly={data.monthly} throughToday={totals}/>
      <DashboardCard><h3>Capacidad por sala</h3><p>De mayor a menor ocupación. Cada barra representa todos los turnos de la sala.</p>
        <p className="capacity-legend"><span>🟩 Reservados</span><span>⬜ Abiertos sin reservar</span><span>🟥 Bloqueados</span><span>│ Objetivo {number(data.target)} reservas</span></p>
        <div className="table-scroll"><table><thead><tr>{['Sala','Capacidad','Abiertos','Reservas','Ocupación','Bloqueados'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>
          {data.rooms.map(room=><tr key={room.id}><td><i className="dot" style={{background:room.color}}/>{room.name}</td><td><div className="capacity-bar" aria-label={room.complete?`${room.reservedSlots} reservados, ${room.freeSlots} libres y ${room.blockedSlots} bloqueados`:'Cobertura incompleta'}>
            {room.complete&&room.totalSlots>0&&<><i className="reserved" style={{width:room.reservedSlots/room.totalSlots*100+'%'}}/><i className="free" style={{width:room.freeSlots/room.totalSlots*100+'%'}}/><i className="blocked" style={{width:room.blockedSlots/room.totalSlots*100+'%'}}/>{data.target<=room.totalSlots&&<b title={`Objetivo: ${data.target}`} style={{left:data.target/room.totalSlots*100+'%'}}/>}</>}
          </div></td><td>{number(room.openSlots)}</td><td>{number(room.reservedSlots)}</td><td><b>{pct(room.rate)}</b></td><td>{number(room.complete?room.blockedSlots:null)}</td></tr>)}
          <tr className="total-row"><td>Total</td><td/><td>{value('open')}</td><td>{value('reserved')}</td><td>{pct(totals.rate)}</td><td>{value('blocked')}</td></tr>
        </tbody></table></div>
      </DashboardCard>
    </div>
    <DashboardCard><h3>Cada sala, día por día de la semana</h3><p>Cada casilla suma esos días del período e indica reservados, abiertos y bloqueados.</p><p className="capacity-legend">🟩 50% o más · 🟨 30% a 49% · 🟥 Menos de 30%</p>
      <div className="table-scroll"><table><thead><tr><th>Sala</th>{days.map((day,i)=><th key={day}>{day}<small>{data.dayCounts[i]} días</small></th>)}</tr></thead><tbody>
        {data.rooms.map(room=><tr key={room.id}><td>{room.name}</td>{room.weekdays.map((b,i)=><Cell key={i} value={b} complete={room.complete}/>)}</tr>)}
        <tr className="total-row"><td>Todas las salas</td>{data.weekdays.map((b,i)=><Cell key={i} value={b} complete={complete}/>)}</tr>
      </tbody></table></div>
    </DashboardCard>
    <DashboardCard><h3>Resumen por sala: cuándo vende y qué hacer</h3><p>Franjas: antes de las 14 h, de 14 a 18 h, de 18 a 21 h y desde las 21 h. Grupos: lunes a jueves, viernes y sábado/domingo.</p>
      <div className="table-scroll"><table><thead><tr><th>Sala</th><th>Vende mejor</th><th>Vende peor</th><th>Qué hacer</th></tr></thead><tbody>{data.rooms.map(room=><tr key={room.id}><td>{room.name}</td><td><Band value={room.best}/></td><td><Band value={room.worst}/></td><td>{room.advice}</td></tr>)}</tbody></table></div>
      <p>Solo se comparan franjas con al menos 4 turnos abiertos. Las sugerencias se calculan con los datos del período y requieren evaluación operativa.</p>
    </DashboardCard>
  </section>;
}
