// Read-only Bookeo audit. Never stores customer data, API keys or navigation tokens.
import nextEnv from '@next/env';
import {mkdir,writeFile} from 'node:fs/promises';
nextEnv.loadEnvConfig(process.cwd(),false,{info(){},error(){}});
const today=new Date(Date.now()-3*3600000).toISOString().slice(0,10);
const month=process.argv[2];
if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||''))throw Error('Provide YYYY-MM');
const [year,m]=month.split('-').map(Number);
const through=[today,new Date(Date.UTC(year,m,0)).toISOString().slice(0,10)].sort()[0];
const range={startTime:month+'-01T00:00:00-03:00',endTime:through+'T23:59:59-03:00'};
const folder=new URL('../.cache/bookeo-block-audit/',import.meta.url);
await mkdir(folder,{recursive:true});
let lastCall=0,calls=0;
async function get(path,params){
  const delay=Math.max(0,lastCall+20000-Date.now());
  if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
  lastCall=Date.now();calls++;
  const url=new URL('https://api.bookeo.com/v2'+path);
  for(const [key,value] of Object.entries(params))url.searchParams.set(key,String(value));
  const r=await fetch(url,{headers:{'X-Bookeo-apiKey':process.env.BOOKEO_API_KEY,'X-Bookeo-secretKey':process.env.BOOKEO_SECRET_KEY},signal:AbortSignal.timeout(25000)});
  if(!r.ok)throw Error(`Bookeo ${path} HTTP ${r.status}; Retry-After ${r.headers.get('retry-after')}`);
  return r.json();
}
async function list(path,params,project){
  const rows=[];let token,total=1;
  for(let page=1;page<=total;page++){
    if(page>40)throw Error('Pagination safety limit');
    const j=await get(path,page===1?params:{pageNavigationToken:token,pageNumber:page});
    total=Number(j.info?.totalPages||1);token=j.info?.pageNavigationToken||token;
    rows.push(...(j.data||[]).map(project));
    console.log(JSON.stringify({path,page,totalPages:total,rows:rows.length}));
    if(page<total&&!token)throw Error('Missing page navigation token');
  }
  await writeFile(new URL(path.slice(1).replaceAll('/','-')+'.json',folder),JSON.stringify(rows));
  return rows;
}
try{
  const products=await list('/settings/products',{},r=>({id:r.productId,name:r.name,type:r.type,visible:r.shownToCustomers}));
  const seatblocks=await list('/seatblocks',{...range,itemsPerPage:100},r=>({id:r.id,productId:r.productId,eventId:r.eventId,startTime:r.startTime,numSeats:r.numSeats}));
  const resourceblocks=await list('/resourceblocks',{...range,itemsPerPage:100},r=>({id:r.id,startTime:r.startTime,endTime:r.endTime,resources:r.resources?.map(x=>({id:x.id,name:x.name}))}));
  const slots=await list('/availability/slots',{...range,mode:'backend',itemsPerPage:300},r=>({productId:r.productId,eventId:r.eventId,startTime:r.startTime,endTime:r.endTime,seats:r.numSeatsAvailable,resources:r.resources?.map(x=>x.id)}));
  const bookings=await list('/bookings',{...range,includeCanceled:true,itemsPerPage:100},r=>({productId:r.productId,startTime:r.startTime,canceled:r.canceled,accepted:r.accepted}));
  const key=r=>r.productId+'|'+Date.parse(r.startTime);
  const active=new Set(bookings.filter(r=>!r.canceled&&r.accepted!==false).map(key));
  const canceled=new Set(bookings.filter(r=>r.canceled).map(key));
  const seats=new Set(seatblocks.map(key));
  const zero=slots.filter(r=>r.seats===0&&!active.has(key(r)));
  const mappedResource=r=>resourceblocks.some(b=>Date.parse(b.startTime)<Date.parse(r.endTime)&&Date.parse(b.endTime)>Date.parse(r.startTime)&&b.resources?.some(x=>r.resources?.includes(x.id)));
  const byRoom=products.filter(p=>slots.some(s=>s.productId===p.id)).map(p=>{
    const all=slots.filter(s=>s.productId===p.id),z=zero.filter(s=>s.productId===p.id);
    return {room:p.name,slots:all.length,reserved:all.filter(s=>active.has(key(s))).length,zeroWithoutActiveBooking:z.length,zeroWithSeatBlock:z.filter(s=>seats.has(key(s))).length,zeroWithResourceBlock:z.filter(mappedResource).length,zeroWithCanceledBooking:z.filter(s=>canceled.has(key(s))).length,zeroWithoutExplicitBlock:z.filter(s=>!seats.has(key(s))&&!mappedResource(s)).length};
  });
  const summary={readOnly:true,from:month+'-01',through,calls,products:products.length,seatBlockRecords:seatblocks.length,resourceBlockRecords:resourceblocks.length,slots:slots.length,bookings:bookings.length,zeroWithoutActiveBooking:zero.length,byRoom};
  await writeFile(new URL('summary.json',folder),JSON.stringify(summary,null,2));
  console.log(JSON.stringify(summary,null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
