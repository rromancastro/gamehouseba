import {number} from '../data/dashboard';

export function ReservationProjection({data}) {
  const maximum = Math.max(1,data.projection || 0,data.played + data.futureReserved,data.previous || 0,data.previousSameDay || 0) * 1.06;
  const position = value => value / maximum * 100 + '%';
  return <>
    <div className="projection-comparison" title="Proyección al ritmo de días completos importados; las reservas futuras son solo las ya importadas">
      <div className="projection-track">
        <span style={{width:position(data.played)}} />
        <span className="reserved" style={{width:position(data.futureReserved)}} />
        <span className="striped" style={{width:position(Math.max(0,(data.projection || 0)-data.played-data.futureReserved))}} />
      </div>
      {data.previousSameDay != null && <>
        <span className="projection-marker same-day" style={{left:position(data.previousSameDay)}} />
        <span className="projection-label below" style={{left:`clamp(65px, ${position(data.previousSameDay)}, calc(100% - 65px))`}}>Al mismo día: {number(data.previousSameDay)}</span>
      </>}
      {data.previous != null && <>
        <span className="projection-marker previous-month" style={{left:position(data.previous)}} />
        <span className="projection-label above" style={{left:`clamp(65px, ${position(data.previous)}, calc(100% - 65px))`}}>Mes pasado: {number(data.previous)}</span>
      </>}
      {data.projection != null && <span className="projection-label projected" style={{left:`clamp(65px, ${position(data.projection)}, calc(100% - 65px))`}}>Proyección: {number(data.projection)}</span>}
    </div>
    <p>Jugadas + ya reservadas para lo que queda: <b>{number(data.played + data.futureReserved)}</b></p>
    <div className="chart-legend">
      <span><i style={{background:'#3689e6'}} />Jugadas</span>
      <span><i style={{background:'#294f79'}} />Ya reservadas para lo que queda: <b>{number(data.futureReserved)}</b></span>
      <span><i className="projection-legend-striped" />Lo que falta según el ritmo del mes</span>
      <span><i className="projection-legend-dotted" />Mes pasado al mismo día</span>
      <span><i className="projection-legend-line" />Mes pasado completo</span>
    </div>
  </>;
}
