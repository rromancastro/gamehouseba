'use client';
import {useId,useEffect,useRef,useState} from 'react';
import {weeklySales} from '@/app/lib/dashboard/weeklySales.mjs';
import './weeklySalesChart.scss';

const shortDate=ms=>{const d=new Date(ms);return `${d.getUTCDate()}/${d.getUTCMonth()+1}`;};
const num=n=>n==null?'—':n.toLocaleString('es-AR');

export function WeeklySalesChart({reservations,sales,year,month}) {
  const id=useId().replace(/:/g,'');
  const weeks=weeklySales({reservations,sales,year,month});
  const container=useRef(null);
  const [availableWidth,setAvailableWidth]=useState(0);
  useEffect(()=>{
    if(!container.current)return;
    const observer=new ResizeObserver(([entry])=>setAvailableWidth(Math.round(entry.contentRect.width)));
    observer.observe(container.current);
    return ()=>observer.disconnect();
  },[weeks.length]);
  if(!weeks.length)return <p>No hay días transcurridos en este mes.</p>;
  const width=Math.max(650,weeks.length*130,availableWidth),height=270,left=36,right=12,top=38,plotHeight=165;
  const cell=(width-left-right)/weeks.length;
  const max=Math.max(50,Math.ceil(Math.max(0,...weeks.flatMap(w=>[w.sales||0,w.reservations||0]))*1.2/50)*50);
  const x=i=>left+cell*(i+.5),y=n=>top+plotHeight-(n/max)*plotHeight;
  const complete=weeks.filter(w=>!w.partial),first=complete[0],last=complete.at(-1);
  const trend=complete.length>=2&&first.sales>0?Math.round((last.sales-first.sales)/first.sales*100):null;
  const salesTotal=sales.some(v=>!Number.isFinite(v))?null:sales.reduce((s,n)=>s+n,0);
  const reservationsTotal=reservations.some(v=>!Number.isFinite(v))?null:reservations.reduce((s,n)=>s+n,0);
  return <div className="weekly-sales-chart">
    <p>Semanas de lunes a domingo · Total hasta hoy: {num(salesTotal)} vendidas / {num(reservationsTotal)} reservas · Rayas = semana incompleta</p>
    <div className="weekly-sales-legend"><span className="sales"><i />Vendidas</span><span className="reference"><i />Reservas por fecha de juego (referencia)</span></div>
    <div ref={container} className="weekly-sales-scroll" tabIndex={0} role="region" aria-label="Ventas por semana; desplazamiento horizontal">
      <svg viewBox={`0 0 ${width} ${height}`} style={{minWidth:width}} role="img" aria-label="Comparación semanal de ventas y reservas">
        <title>Vendidas por semana</title>
        <defs>
          <pattern id={id+'-stripe'} patternUnits="userSpaceOnUse" width="9" height="9" patternTransform="rotate(45)"><line x1="0" x2="0" y1="0" y2="9" stroke="#ffffff" strokeOpacity="0.2" strokeWidth="2" /></pattern>
          <marker id={id+'-arrow'} markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6" fill="none" stroke="#e6bd48" /></marker>
        </defs>
        {Array.from({length:6},(_,i)=>{const value=max*i/5;return <g key={i}><line x1={left} x2={width-right} y1={y(value)} y2={y(value)} stroke="#33332f" /><text x={left-7} y={y(value)+4} textAnchor="end" className="axis-label">{Math.round(value)}</text></g>;})}
        {weeks.map(w=><g key={w.start}>
          {[[w.sales,'#dc6027',-1],[w.reservations,'#3689e6',1]].map(([value,color,side])=>{
            const barWidth=cell*.33,bx=side<0?x(w.index)-barWidth:x(w.index);
            return value!=null&&<g key={side}>
              <rect x={bx} y={y(value)} width={barWidth} height={top+plotHeight-y(value)} fill={color} opacity={w.partial ? 0.5 : 1}><title>{w.indexLabel} · {side<0?'Vendidas':'Reservas'}: {value}</title></rect>
              {w.partial&&<rect x={bx} y={y(value)} width={barWidth} height={top+plotHeight-y(value)} fill={`url(#${id}-stripe)`} />}
              <text x={bx+barWidth/2} y={y(value)-6} textAnchor="middle" className={side<0?'sales-value':'reference-value'}>{num(value)}</text>
            </g>;
          })}
          {w.sales==null&&<text x={x(w.index)-cell*.16} y={top+plotHeight-8} textAnchor="middle" className="axis-label">—</text>}
          {w.reservations==null&&<text x={x(w.index)+cell*.16} y={top+plotHeight-8} textAnchor="middle" className="axis-label">—</text>}
          <text x={x(w.index)} y={top+plotHeight+18} textAnchor="middle" className="date-label"><tspan x={x(w.index)}>{w.indexLabel}</tspan><tspan x={x(w.index)} dy="15">{shortDate(w.start)} – {shortDate(w.end)}</tspan>{w.inProgress?<tspan x={x(w.index)} dy="15">(en curso)</tspan>:w.startsBeforeMonth?<tspan x={x(w.index)} dy="15">(desde 1/{month+1})</tspan>:null}</text>
        </g>)}
        {trend!=null&&<g>
          <text x={(x(first.index)+x(last.index))/2} y="15" textAnchor="middle" className="trend-label">Vendidas: {num(first.sales)} → {num(last.sales)} ({trend>0?'+':''}{trend}%) en {last.index-first.index} semanas</text>
          <path d={`M${x(first.index)-cell*.15},${Math.max(32,y(first.sales)-24)} Q${(x(first.index)+x(last.index))/2},18 ${x(last.index)-cell*.15},${Math.max(32,y(last.sales)-24)}`} stroke="#e6bd48" strokeWidth="1.6" fill="none" markerEnd={`url(#${id}-arrow)`} />
        </g>}
      </svg>
    </div>
  </div>;
}
