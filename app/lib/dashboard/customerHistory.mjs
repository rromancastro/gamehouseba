import {cancellationContactKeys} from './cancellations.mjs';

const time=value=>{
  if(!value)return NaN;
  const text=String(value).replace(' ','T');
  return Date.parse(/(?:Z|[+-]\d\d:\d\d)$/.test(text)?text:text+'Z');
};
// Classify bookings against the entire account before applying site/month filters.
export function classifyCustomerHistory(rows){
  const seen=new Set(),unknownDate=new Set(),result=new Map();
  const active=rows.filter(r=>!r.canceled&&r.accepted!==0&&r.accepted!==false).map(row=>({row,keys:customerKeys(row),created:time(row.creation_time_utc)}));
  for(const item of active)if(!Number.isFinite(item.created))for(const key of item.keys)unknownDate.add(key);
  active.sort((a,b)=>(Number.isFinite(a.created)?a.created:Infinity)-(Number.isFinite(b.created)?b.created:Infinity)||String(a.row.booking_number||'').localeCompare(String(b.row.booking_number||'')));
  for(const {row,keys,created} of active){
    if(!keys.length){result.set(row,'Sin contacto');continue;}
    if(!Number.isFinite(created)){result.set(row,'Sin fecha');continue;}
    result.set(row,keys.some(key=>seen.has(key))?'Recurrentes':keys.some(key=>unknownDate.has(key))?'Sin fecha':'Nuevos');
    for(const key of keys)seen.add(key);
  }
  return result;
}


const namePart=value=>{
  const name=String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
  return !['null','unknown','sin informar'].includes(name)&&/^[\p{L}][\p{L}\s.'’-]*$/u.test(name)?name:null;
};
const customerKeys=row=>{
  const keys=new Set(cancellationContactKeys(row));
  for(const [first,last] of [[row.customer_first_name,row.customer_last_name],[row.export_first_name,row.export_last_name]]){
    const a=namePart(first),b=namePart(last);
    if(a&&b)keys.add('name:'+a+' '+b);
  }
  return [...keys];
};
