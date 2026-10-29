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
  // Merge identities across the full history, including changed contacts.
  const parents = new Map();
  const root = key => {
    if (!parents.has(key)) parents.set(key, key);
    if (parents.get(key) !== key) parents.set(key, root(parents.get(key)));
    return parents.get(key);
  };
  for (const {keys} of active) {
    for (const key of keys) parents.set(root(key), root(keys[0]));
  }
  const counts = new Map();
  for (const {keys} of active) {
    if (keys.length) {
      const id = root(keys[0]);
      counts.set(id, (counts.get(id) || 0) + 1);
    }
  }
  result.customers = new Map(active.filter(item => item.keys.length).map(({row, keys}) => {
    const id = root(keys[0]);
    return [row, {id, bookings: counts.get(id)}];
  }));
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

export function repeatCustomerSummary(rows, history) {
  const customers = new Map();
  for (const row of rows) {
    const customer = history.customers.get(row);
    if (customer) customers.set(customer.id, customer);
  }
  const total = customers.size;
  const repeat = [...customers.values()].filter(customer => customer.bookings > 1).length;
  const counts = new Map();
  for (const customer of customers.values()) {
    if (customer.bookings > 1) {
      const bucket = Math.min(customer.bookings, 5);
      counts.set(bucket, (counts.get(bucket) || 0) + 1);
    }
  }
  const distribution = [...counts].sort(([a], [b]) => a - b).map(([times, count]) => ({
    times, count, percent: Math.round(count / repeat * 100),
  }));
  return {total, repeat, distribution};
}
