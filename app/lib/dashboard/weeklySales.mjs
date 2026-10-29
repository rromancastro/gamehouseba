const DAY=86400000;
export function weeklySales({reservations,sales,year,month}) {
  const weeks=new Map(),monthStart=Date.UTC(year,month,1),monthEnd=Date.UTC(year,month+1,0);
  const count=Math.max(reservations.length,sales.length),asOf=Date.UTC(year,month,count);
  for(let i=0;i<count;i++) {
    const date=Date.UTC(year,month,i+1),weekday=(new Date(date).getUTCDay()+6)%7;
    const start=date-weekday*DAY,end=start+6*DAY;
    if(!weeks.has(start))weeks.set(start,{start,end,sales:0,reservations:0,partial:start<monthStart||end>monthEnd||end>asOf});
    const week=weeks.get(start);
    if(!Number.isFinite(sales[i]))week.sales=null;
    else if(week.sales!=null)week.sales+=sales[i];
    if(!Number.isFinite(reservations[i]))week.reservations=null;
    else if(week.reservations!=null)week.reservations+=reservations[i];
    if(week.sales==null||week.reservations==null)week.partial=true;
  }
  return [...weeks.values()].map((week,index)=>({...week,index,indexLabel:`Semana ${index+1}`,inProgress:week.end>asOf&&asOf<monthEnd,startsBeforeMonth:week.start<monthStart}));
}
