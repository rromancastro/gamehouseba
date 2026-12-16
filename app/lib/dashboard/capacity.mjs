const ratio=(reserved,open)=>open?Math.round(reserved/open*1000)/10:null;
const bucket=()=>({open:0,reserved:0,blocked:0,rate:null});
const labels=['Antes de 14 h','14 a 18 h','18 a 21 h','21 h o más'];
const groups=['Lun a jue','Viernes','Sáb y dom'];
export function buildCapacity({rooms,calculate,from,to,nowUtc,bookingCovered,target}) {
  const end=[to,new Date(Date.parse(nowUtc.replace(' ','T')+'Z')-3*3600000).toISOString().slice(0,10)].sort()[0];
  const dayCounts=Array(7).fill(0);
  for(let t=Date.parse(from+'T12:00:00Z');t<=Date.parse(end+'T12:00:00Z');t+=86400000)dayCounts[(new Date(t).getUTCDay()+6)%7]++;
  const rows=rooms.map(room=>{
    const detail=calculate({productIds:[room.id],from,to,nowUtc,bookingCovered,includeWholeDay:true,includeCells:true});
    const weekdays=Array.from({length:7},bucket),bands=Array.from({length:12},(_,i)=>({...bucket(),label:groups[Math.floor(i/4)]+' · '+labels[i%4]}));
    for(const cell of detail.cells||[]) {
      const date=new Date(Date.parse(cell.startTime.replace(' ','T')+'Z')-3*3600000);
      const day=(date.getUTCDay()+6)%7,hour=date.getUTCHours()+date.getUTCMinutes()/60;
      const band=(day<4?0:day===4?1:2)*4+(hour<14?0:hour<18?1:hour<21?2:3);
      for(const b of [weekdays[day],bands[band]]){
        if(cell.status==='blocked')b.blocked++;else {b.open++;if(cell.status==='reserved')b.reserved++;}
      }
    }
    for(const b of [...weekdays,...bands])b.rate=detail.complete?ratio(b.reserved,b.open):null;
    const ranked=bands.filter(b=>detail.complete&&b.open>=4).sort((a,b)=>b.rate-a.rate||b.open-a.open||a.label.localeCompare(b.label));
    const best=ranked[0]||null,worst=ranked.at(-1)||null;
    const opportunity=ranked.find(b=>b.rate>=50&&b.blocked>0);
    const advice=!detail.complete?'Faltan datos de capacidad para analizar este período.':!best?'Sin franjas con al menos 4 turnos abiertos.':[
      opportunity?`${opportunity.label}: ${opportunity.rate}% reservado y ${opportunity.blocked} bloqueados; evaluar abrir más turnos.`:null,
      worst&&worst.rate<30?`${worst.label}: ${worst.rate}% reservado; evaluar reducir la apertura.`:null,
      !opportunity&&(!worst||worst.rate>=30)?`La franja con mayor ocupación es ${best.label}; mantener su disponibilidad.`:null,
    ].filter(Boolean).join(' ');
    const {cells,...metrics}=detail;
    return {id:room.id,name:room.name,color:room.color,...metrics,weekdays,best,worst,advice};
  }).sort((a,b)=>(b.rate??-1)-(a.rate??-1)||a.name.localeCompare(b.name));
  const complete=rows.length>0&&rows.every(r=>r.complete);
  const totals={open:0,reserved:0,blocked:0,total:0,free:0,rate:null};
  const weekdays=Array.from({length:7},bucket);
  for(const row of rows){
    totals.open+=row.openSlots||0;totals.reserved+=row.reservedSlots||0;totals.blocked+=row.blockedSlots||0;totals.total+=row.totalSlots||0;totals.free+=row.freeSlots||0;
    row.weekdays.forEach((b,i)=>{for(const key of ['open','reserved','blocked'])weekdays[i][key]+=b[key];});
  }
  totals.rate=complete?ratio(totals.reserved,totals.open):null;
  weekdays.forEach(b=>b.rate=complete?ratio(b.reserved,b.open):null);
  // Only the overview card spans the whole month. The room/day analyses retain
  // their existing through-today scope and are labelled with that date range.
  const month=calculate({productIds:rooms.map(room=>room.id),from,to,nowUtc,bookingCovered,includeWholeDay:true,includeFuture:true,includeCells:true});
  const monthly={from,to,complete:month.complete===true,totals:{open:month.openSlots,reserved:month.reservedSlots,free:month.freeSlots,blocked:month.complete?month.blockedSlots:null,total:month.totalSlots,rate:month.rate},coveredDays:month.coveredDays,totalDays:month.totalDays};
  return {from,to:end,target,dayCounts,rooms:rows,totals,weekdays,complete,monthly};
}
