const DAY = 86400000;
export const CANCELLATION_WINDOW_DAYS = 15;
const instant = value => {
  if (!value) return NaN;
  const text = String(value).replace(' ','T');
  return Date.parse(/(?:Z|[+-]\d\d:\d\d)$/.test(text) ? text : text+'Z');
};
export function cancellationPhoneKey(value) {
  const text = String(value || '').trim();
  let digits = text.replace(/\D/g,'').replace(/^00/,'');
  if (digits.length < 8 || digits.length > 15 || /^(\d)\1+$/.test(digits)) return null;
  // Argentine mobile 54 9 and landline-style 54 prefixes compare identically.
  if (digits.startsWith('549')) digits = '54'+digits.slice(3);
  else if (!text.startsWith('+') && !text.startsWith('00') && !digits.startsWith('54')) {
    digits = digits.replace(/^0/,'');
    if (digits.startsWith('1115') && digits.length === 12) digits = '11'+digits.slice(4);
    if (digits.length === 10) digits = '54'+digits;
  }
  return 'phone:'+digits;
}
export function cancellationContactKeys(row) {
  const keys = new Set();
  for (const email of [row.contact_email,row.export_email]) {
    const normalized = String(email || '').normalize('NFKC').trim().toLowerCase();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) keys.add('email:'+normalized);
  }
  let phones = row.contact_phones;
  if (typeof phones === 'string') {try {phones=JSON.parse(phones);} catch {phones=[];}}
  for (const phone of [row.export_phone,...(Array.isArray(phones) ? phones.map(p=>p.number) : [])]) {
    const key = cancellationPhoneKey(phone); if (key) keys.add(key);
  }
  return [...keys];
}

// Pass the full account's imported rows, before filtering the displayed site/month.
// Match indexes avoid an O(cancelled * all bookings) scan.
export function classifyCancellations(rows, coveredDate) {
  const index = new Map(), result = new Map();
  const enriched = rows.map((row,i)=>({row,id:row.booking_number ?? i,keys:cancellationContactKeys(row),start:instant(row.start_time_utc)}));
  for (const item of enriched) {
    const r=item.row;
    if (r.canceled || r.accepted === 0 || r.accepted === false || r.no_show || !Number.isFinite(item.start)) continue;
    for (const key of item.keys) {if(!index.has(key))index.set(key,[]);index.get(key).push(item);}
  }
  for (const list of index.values()) list.sort((a,b)=>a.start-b.start);
  for (const item of enriched) {
    if (!item.row.canceled) continue;
    const lower=item.start-15*DAY, upper=item.start+15*DAY;
    let replacement=false;
    for (const key of item.keys) {
      const list=index.get(key)||[];
      let lo=0,hi=list.length;
      while(lo<hi){const mid=(lo+hi)>>>1;if(list[mid].start<lower)lo=mid+1;else hi=mid;}
      for(let i=lo;i<list.length && list[i].start<=upper;i++) {
        const other=list[i];
        if(other.id!==item.id && (other.start!==item.start || other.row.product_id!==item.row.product_id)){replacement=true;break;}
      }
      if(replacement)break;
    }
    if(replacement){result.set(item.id,{category:'rescheduled'});continue;}
    const canceled=instant(item.row.canceled_at_utc);
    if (!item.keys.length || !Number.isFinite(item.start) || !Number.isFinite(canceled)) {
      result.set(item.id,{category:'unknown',reason:'missing_data'});continue;
    }
    // Missing future/history coverage cannot prove there is no other booking.
    let complete=true;
    if(coveredDate)for(let t=lower;t<=upper;t+=DAY){
      const date=new Date(t-3*3600000).toISOString().slice(0,10);
      if(!coveredDate(date)){complete=false;break;}
    }
    if(!complete){result.set(item.id,{category:'unknown',reason:'window_incomplete'});continue;}
    result.set(item.id,{category:item.start-canceled>=DAY ? 'early' : 'no_show'});
  }
  return result;
}

export function cancellationTotals(rows,classifications) {
  const totals={noShow:0,early:0,rescheduled:0,unknown:0,pendingWindow:0};
  rows.forEach((row,i)=>{
    if(!row.canceled)return;
    const item=classifications.get(row.booking_number ?? i);
    if(item?.category==='no_show')totals.noShow++;
    else if(item?.category==='early')totals.early++;
    else if(item?.category==='rescheduled')totals.rescheduled++;
    else {totals.unknown++;if(item?.reason==='window_incomplete')totals.pendingWindow++;}
  });
  return totals;
}
