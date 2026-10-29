import './dailySalesChart.scss';

const average=values=>{
  const known=values.filter(Number.isFinite);
  return known.length?known.reduce((sum,n)=>sum+n,0)/known.length:null;
};
const format=value=>value.toLocaleString('es-AR',{maximumFractionDigits:1});

export function DailySalesChart({reservations,sales,year,month}) {
  const count=reservations.length;
  if(!count)return <p>No hay días transcurridos en el mes seleccionado.</p>;
  const left=38,right=140,top=22,plotHeight=210,bottom=50;
  const width=Math.max(720,count*36+left+right),height=top+plotHeight+bottom;
  const plotWidth=width-left-right,cellWidth=plotWidth/count;
  const ceiling=Math.max(10,Math.ceil(Math.max(0,...reservations.filter(Number.isFinite),...sales.filter(Number.isFinite))*1.15/10)*10);
  const x=i=>left+(i+.5)*cellWidth;
  const y=n=>top+plotHeight-(n/ceiling)*plotHeight;
  const meanReservations=average(reservations),meanSales=average(sales);
  let connected=false;
  const path=sales.map((value,i)=>{
    if(!Number.isFinite(value)){connected=false;return '';}
    const command=connected?'L':'M';connected=true;
    return `${command}${x(i)},${y(value)}`;
  }).join(' ');
  const dates=Array.from({length:count},(_,i)=>new Date(Date.UTC(year,month,i+1,12)));
  const initials=['D','L','M','X','J','V','S'];
  const sameAverage=meanSales!=null&&meanReservations!=null&&Math.abs(y(meanSales)-y(meanReservations))<16;
  return <div className="daily-sales-chart">
    <div className="daily-sales-legend">
      <span><i className="bar-key" />Reservas</span>
      <span><i className="line-key" />Vendidas</span>
      <span><i className="weekend-key" />Franjas amarillas: viernes, sábado y domingo</span>
    </div>
    <div className="daily-sales-scroll" tabIndex={0} role="region" aria-label="Gráfico de reservas y ventas por día; desplazamiento horizontal">
      <svg viewBox={`0 0 ${width} ${height}`} style={{minWidth:width}} role="img" aria-label="Reservas en barras azules y ventas en línea naranja, hasta hoy">
        <title>Reservas vs. vendidas, día a día</title>
        {dates.map((date,i)=>[0,5,6].includes(date.getUTCDay())&&<rect key={i} x={left+i*cellWidth} y={top} width={cellWidth} height={plotHeight+44} fill="#e6bd36" opacity="0.12" />)}
        {Array.from({length:7},(_,i)=>{
          const value=ceiling*i/6;
          return <g key={i}><line x1={left} x2={width-right} y1={y(value)} y2={y(value)} stroke="#33332f" /><text x={left-7} y={y(value)+3} textAnchor="end" className="axis-label">{Math.round(value)}</text></g>;
        })}
        {reservations.map((value,i)=>Number.isFinite(value)&&<g key={i}>
          <rect x={x(i)-cellWidth*.3} y={y(value)} width={cellWidth*.6} height={top+plotHeight-y(value)} rx="1" fill="#3689e6"><title>{i+1}/{month+1} · Reservas: {value}</title></rect>
        </g>)}
        {[[meanReservations,'#3689e6','Prom. reservas'],[meanSales,'#dc5422','Prom. vendidas']].map(([value,color,label],i)=>value!=null&&<g key={label}>
          <line x1={left} x2={width-right} y1={y(value)} y2={y(value)} stroke={color} strokeDasharray="2 3" opacity="0.8" />
          <text x={width-right+8} y={y(value)+(sameAverage?(i?13:-5):3)} fill={color} className="average-label">{label}: {format(value)}</text>
        </g>)}
        <path d={path} fill="none" stroke="#dc5422" strokeWidth="2" strokeLinejoin="round" />
        {sales.map((value,i)=>{
          if(!Number.isFinite(value))return null;
          const above=y(value)-10;
          const barLabel=Number.isFinite(reservations[i])?y(reservations[i])-6:null;
          const collision=barLabel!=null&&Math.abs(above-barLabel)<17;
          const below=y(value)+15;
          const labelY=collision?(below<top+plotHeight-2?below:Math.min(above,barLabel)-13):above;
          return <g key={i}>
            <circle cx={x(i)} cy={y(value)} r="3" fill="#dc5422" stroke="#191918" strokeWidth="1.5"><title>{i+1}/{month+1} · Vendidas: {value}</title></circle>
            <circle cx={x(i)} cy={labelY-3} r={Math.max(8,format(value).length*2.5+2)} className="sales-value-circle" />
            <text x={x(i)} y={labelY} textAnchor="middle" className="sales-point-value">{format(value)}</text>
          </g>;
        })}
        {dates.map((date,i)=>{
          const weekend=[0,5,6].includes(date.getUTCDay());
          return <text key={i} x={x(i)} y={top+plotHeight+16} textAnchor="middle" className={weekend?'date-label weekend':'date-label'}>
            <tspan x={x(i)}>{initials[date.getUTCDay()]}</tspan><tspan x={x(i)} dy="14">{i+1}/{month+1}</tspan>
          </text>;
        })}
        <g className="bar-values-foreground" pointerEvents="none">
          {reservations.map((value,i)=>Number.isFinite(value)&&(
            <text key={i} x={x(i)} y={y(value)-6} textAnchor="middle" className="bar-value">{format(value)}</text>
          ))}
        </g>
      </svg>
    </div>
  </div>;
}
