const DAY=86400000;
const ms=value=>{
  const text=String(value).replace(' ','T');
  return Date.parse(/(?:Z|[+-]\d\d:\d\d)$/.test(text)?text:text+'Z');
};
const dateAt=t=>new Date(t-3*3600000).toISOString().slice(0,10);
// MySQL dateStrings omit .000 while slot snapshots retain milliseconds.
// Compare actual instants so an occupied slot cannot also become a block.
const cell=row=>JSON.stringify([String(row.product_id),ms(row.start_time_utc)]);
const active=row=>!row.canceled&&row.accepted!==0&&row.accepted!==false;

// Counts room/starting-time opportunities, not seats or booking documents.
export function calculateOccupancy({snapshots=[],bookings=[],productIds,from,to,nowUtc,bookingCovered=()=>true,...options}) {
  return occupancy({snapshots,bookings,productIds,from,to,nowUtc,bookingCovered,...options},ms);
}

// Share timestamp parsing across the monthly, daily and per-room calculations.
// The cache belongs to one report and is discarded with it.
export function createOccupancyCalculator({snapshots=[],bookings=[]}) {
  const timestamps=new Map();
  const timestamp=value=>{
    if(!timestamps.has(value))timestamps.set(value,ms(value));
    return timestamps.get(value);
  };
  return options=>occupancy({snapshots,bookings,bookingCovered:()=>true,...options},timestamp);
}

function occupancy({snapshots,bookings,productIds,from,to,nowUtc,bookingCovered,includeWholeDay=false,includeCells=false,includeFuture=false},ms) {
  const cutoff=includeWholeDay?Date.parse(dateAt(ms(nowUtc))+'T23:59:59.999-03:00'):ms(nowUtc);
  const periodEnd=Date.parse(to+'T23:59:59.999-03:00');
  const ids=new Set(productIds),end=includeFuture?periodEnd:Math.min(cutoff,periodEnd);
  const first=Date.parse(from+'T00:00:00-03:00');
  if(!Number.isFinite(first)||!Number.isFinite(end)||first>end||!ids.size)return {rate:null,rateIncludingBlocked:null,openSlots:null,playedSlots:null,totalSlots:null,coveredDays:0,totalDays:0,unknownSlots:0,blockedSlots:0,blockedByWeekday:Array(7).fill(0)};
  const relevant=bookings.filter(r=>ids.has(r.product_id)&&active(r)&&ms(r.start_time_utc)>=first&&ms(r.start_time_utc)<=end);
  const booked=new Map();
  for(const r of relevant){const key=cell(r),old=booked.get(key);if(!old||old.no_show&&!r.no_show)booked.set(key,r);}
  const observations=new Map();
  const firstByDay=new Map();
  const registerFirst = r => {
    const key=r.product_id+'|'+dateAt(ms(r.start_time_utc)),value=ms(r.start_time_utc);
    firstByDay.set(key,Math.min(firstByDay.get(key)??Infinity,value));
  };
  relevant.forEach(registerFirst);
  for(const snapshot of snapshots){
    if(snapshot.source_mode!=='backend')continue;
    for(const slot of snapshot.slots){
      registerFirst(slot);
      if(!ids.has(slot.product_id)||ms(slot.start_time_utc)<first||ms(slot.start_time_utc)>end||(!snapshot.historical&&Number(snapshot.captured_ms)>ms(slot.start_time_utc)))continue;
      const key=cell(slot),previous=observations.get(key);
      const retrospective=Number(snapshot.captured_ms)>ms(slot.start_time_utc);
      if(!previous||previous.retrospective&&!retrospective||previous.retrospective===retrospective&&Number(snapshot.captured_ms)>previous.captured)observations.set(key,{...slot,captured:Number(snapshot.captured_ms),retrospective});
    }
  }
  let totalDays=0,coveredDays=0,unknownSlots=0,historicalDays=0;
  for(let start=first;start<=end;start+=DAY){
    totalDays++;const date=dateAt(start),finish=Math.min(start+DAY-1,end);
    if(!bookingCovered(date))continue;
    let complete=true;
    for(const id of ids){
      // Retrospective imports are explicitly marked after the backend probe;
      // ordinary late live captures still do not certify an earlier schedule.
      const firstKnown=firstByDay.get(id+'|'+date)??start;
      if(!snapshots.some(s=>s.source_mode==='backend'&&(!s.product_id||s.product_id===id)&&ms(s.range_start_utc)<=start&&ms(s.range_end_utc)>=finish&&(s.historical||Number(s.captured_ms)<=firstKnown))){complete=false;break;}
    }
    if(complete){coveredDays++;if(snapshots.some(s=>s.historical&&ms(s.range_start_utc)<=start&&ms(s.range_end_utc)>=finish))historicalDays++;}
  }
  const open=new Set(booked.keys());
  let blockedSlots=0;
  const blockedByWeekday=Array(7).fill(0);
  const countBlocked=slot=>{
    blockedSlots++;
    const weekday=(new Date(dateAt(ms(slot.start_time_utc))+'T12:00:00Z').getUTCDay()+6)%7;
    blockedByWeekday[weekday]++;
  };
  for(const [key,slot] of observations){
    // A confirmed reservation consumes capacity even if a later calendar marks
    // the slot closed. Count it once, never as both reserved and blocked.
    if(includeWholeDay&&booked.has(key))continue;
    if(['blocked','closed','unavailable'].includes(slot.status)){
      open.delete(key);booked.delete(key);countBlocked(slot);continue;
    }
    if(booked.has(key))continue;
    if(slot.seats===0){countBlocked(slot);continue;}
    if(slot.seats>0)open.add(key);else unknownSlots++;
  }
  const complete=coveredDays===totalDays&&unknownSlots===0;
  const totalSlots=complete?open.size+blockedSlots:null;
  const played=[...booked.values()].filter(r=>!r.no_show).length;
  const reserved=booked.size;
  const cells=includeCells?[...open].map(key=>({startTime:(observations.get(key)||booked.get(key)).start_time_utc,status:booked.has(key)?'reserved':'free'})).concat([...observations].filter(([key,slot])=>!open.has(key)&&(['blocked','closed','unavailable'].includes(slot.status)||slot.seats===0)).map(([,slot])=>({startTime:slot.start_time_utc,status:'blocked'}))):undefined;
  return {reservedSlots:complete?reserved:null,freeSlots:complete?open.size-reserved:null,
    ...(includeCells?{cells:complete?cells:[],complete}:{}),
    rate:complete&&open.size?Math.round((includeWholeDay?reserved:played)/open.size*1000)/10:null,
    rateIncludingBlocked:complete&&totalSlots?Math.round((includeWholeDay?reserved:played)/totalSlots*1000)/10:null,
    openSlots:complete?open.size:null,playedSlots:complete?[...booked.values()].filter(r=>!r.no_show).length:null,
    totalSlots,coveredDays,totalDays,unknownSlots,blockedSlots,blockedByWeekday,historicalDays};
}
