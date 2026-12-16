// Read-only reconciliation of the dashboard's blocked count. No Bookeo calls.
import nextEnv from '@next/env';
import {openDashboardDatabase} from '../app/lib/dashboard/database.mjs';
import {hydrateSlotSnapshots} from '../app/lib/dashboard/slotSnapshots.mjs';
import {calculateOccupancy} from '../app/lib/dashboard/occupancy.mjs';
import {pathToFileURL} from 'node:url';

const localDate=t=>new Date(t-3*3600000).toISOString().slice(0,10);
const timestamp=value=>Date.parse(String(value).replace(' ','T')+'Z');
const key=row=>JSON.stringify([String(row.product_id),timestamp(row.start_time_utc)]);
const explicit=slot=>['blocked','closed','unavailable'].includes(slot.status);
export function explainBlocked({snapshots,bookings,products,from,to,now=Date.now(),sampleLimit=20}) {
  const endDate=[to,localDate(now)].sort()[0];
  const first=Date.parse(from+'T00:00:00-03:00'),end=Date.parse(endDate+'T23:59:59.999-03:00');
  const active=new Set(bookings.filter(r=>!r.canceled&&r.accepted!==0&&r.accepted!==false).map(key));
  const canceled=new Set(bookings.filter(r=>r.canceled).map(key));
  const observations=new Map();
  for(const snapshot of snapshots) {
    if(snapshot.source_mode!=='backend')continue;
    for(const slot of snapshot.slots) {
      const start=timestamp(slot.start_time_utc),captured=Number(snapshot.captured_ms);
      if(start<first||start>end||(!snapshot.historical&&captured>start))continue;
      const id=key(slot),previous=observations.get(id),retrospective=captured>start;
      if(!previous||previous.retrospective&&!retrospective||previous.retrospective===retrospective&&captured>previous.captured)observations.set(id,{...slot,captured,retrospective});
    }
  }
  const counts=()=>({blocked:0,explicitBlocked:0,explicitClosed:0,explicitUnavailable:0,zeroSeatsWithoutStatus:0,withCanceledBooking:0,retrospective:0});
  const total=counts(),days=new Map(),rooms=new Map(),samples=[];
  for(const [id,slot] of observations) {
    if(active.has(id)||(!explicit(slot)&&slot.seats!==0))continue;
    const date=localDate(timestamp(slot.start_time_utc));
    if(!days.has(date))days.set(date,counts());
    if(!rooms.has(slot.product_id))rooms.set(slot.product_id,{name:products.find(p=>p.product_id===slot.product_id)?.product_name||slot.product_id,...counts()});
    for(const group of [total,days.get(date),rooms.get(slot.product_id)]) {
      group.blocked++;
      if(slot.status==='blocked')group.explicitBlocked++;
      else if(slot.status==='closed')group.explicitClosed++;
      else if(slot.status==='unavailable')group.explicitUnavailable++;
      else group.zeroSeatsWithoutStatus++;
      if(canceled.has(id))group.withCanceledBooking++;
      if(slot.retrospective)group.retrospective++;
    }
    if(samples.length<sampleLimit)samples.push({productId:slot.product_id,room:products.find(p=>p.product_id===slot.product_id)?.product_name||slot.product_id,startTimeUtc:slot.start_time_utc,seats:slot.seats,status:slot.status||'(sin estado)',hasCanceledBooking:canceled.has(id),capturedAt:new Date(slot.captured).toISOString(),retrospective:slot.retrospective});
  }
  const calculated=calculateOccupancy({snapshots,bookings,productIds:products.map(p=>p.product_id),from,to,nowUtc:new Date(now).toISOString().slice(0,23).replace('T',' '),includeWholeDay:true});
  return {from,to:endDate,timeZone:'America/Argentina/Buenos_Aires',total,calculatorBlocked:calculated.blockedSlots,reconciles:total.blocked===calculated.blockedSlots,byRoom:[...rooms.values()],byDay:[...days].sort(([a],[b])=>a.localeCompare(b)).map(([date,values])=>({date,...values})),samples};
}

async function main() {
  const month=process.argv[2];
  if(process.argv.length!==3||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||''))throw Error('USAGE: node scripts/audit-dashboard-blocked.mjs YYYY-MM');
  nextEnv.loadEnvConfig(process.cwd(),false,{info(){},error(){}});
  const [year,m]=month.split('-').map(Number);
  const from=month+'-01',to=new Date(Date.UTC(year,m,0)).toISOString().slice(0,10);
  const start=new Date(from+'T00:00:00-03:00').toISOString().slice(0,23).replace('T',' ');
  const finish=new Date(to+'T23:59:59.999-03:00').toISOString().slice(0,23).replace('T',' ');
  let db;
  try {
    db=await openDashboardDatabase();
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await db.query('START TRANSACTION READ ONLY');
    const [products]=await db.execute('SELECT product_id,product_name FROM dashboard_products ORDER BY product_name');
    const [bookings]=await db.execute('SELECT product_id,start_time_utc,canceled,accepted,no_show FROM dashboard_bookings WHERE start_time_utc>=? AND start_time_utc<=?',[start,finish]);
    const [pages]=await db.execute("SELECT s.snapshot_id,s.range_start_utc,s.range_end_utc,s.product_id,s.source_mode,s.captured_ms,p.page_number,p.data_json,(h.snapshot_id IS NOT NULL) AS historical FROM dashboard_slot_snapshots s JOIN dashboard_slot_pages p ON p.snapshot_id=s.snapshot_id LEFT JOIN dashboard_slot_historical_imports h ON h.snapshot_id=s.snapshot_id WHERE s.status='completed' AND s.range_start_utc<=? AND s.range_end_utc>=? ORDER BY s.captured_ms,p.page_number",[finish,start]);
    await db.rollback();
    console.log(JSON.stringify({readOnly:true,bookeoCalls:0,...explainBlocked({snapshots:hydrateSlotSnapshots(pages),bookings,products,from,to})},null,2));
  } finally {await db?.end();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(error=>{console.error(error.code||error.message);process.exitCode=1;});
