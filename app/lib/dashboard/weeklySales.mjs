const DAY=86400000;
const key=ms=>new Date(ms).toISOString().slice(0,10);

// Whole Monday-Sunday ranges using the full scope, including neighboring months.
export function weeklySales({records,year,month,today,nowUtc,coveredDate=()=>true}) {
  const monthStart=Date.UTC(year,month,1),monthEnd=Date.UTC(year,month+1,0);
  const current=Date.parse(today+'T00:00:00Z');
  if(monthStart>current)return [];
  const start=monthStart-((new Date(monthStart).getUTCDay()+6)%7)*DAY;
  const last=Math.min(current,monthEnd),reservations=new Map(),sales=new Map();
  for(const row of records){
    if(row.canceled||row.accepted===0||row.accepted===false)continue;
    reservations.set(row.date,(reservations.get(row.date)||0)+1);
    if(row.creation_time_utc<=nowUtc)sales.set(row.created,(sales.get(row.created)||0)+1);
  }
  const weeks=[];
  for(let from=start;from<=last;from+=7*DAY){
    const end=from+6*DAY,index=weeks.length;
    const dates=Array.from({length:7},(_,i)=>key(from+i*DAY));
    const knownReservations=dates.every(coveredDate);
    const knownSales=dates.filter(d=>d<=today).every(coveredDate);
    const inProgress=end>=current;
    weeks.push({start:from,end,index,indexLabel:`Semana ${index+1}`,
      reservations:knownReservations?dates.reduce((sum,date)=>sum+(reservations.get(date)||0),0):null,
      sales:knownSales?dates.reduce((sum,date)=>sum+(sales.get(date)||0),0):null,
      partial:inProgress||!knownReservations||!knownSales,inProgress,
    });
  }
  return weeks.map((week,index)=>{
    const previousDates=Array.from({length:7},(_,i)=>key(week.start-7*DAY+i*DAY));
    const previous=index>0?weeks[index-1].sales:previousDates.every(coveredDate)?previousDates.reduce((sum,date)=>sum+(sales.get(date)||0),0):null;
    const salesChange=week.sales==null||previous==null?null:previous===0?(week.sales===0?0:null):Math.round((week.sales-previous)/previous*100);
    return {...week,salesChange};
  });
}
