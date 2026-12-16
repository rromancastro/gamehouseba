// Read-only Bookeo reconciliation. Outputs aggregates, never customer details.
import nextEnv from '@next/env';
import {mkdir,writeFile} from 'node:fs/promises';
nextEnv.loadEnvConfig(process.cwd(),false,{info(){},error(){}});
const month=process.argv[2];
if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||''))throw Error('Provide YYYY-MM');
const [year,m]=month.split('-').map(Number);
const end=new Date(Date.UTC(year,m,0)).toISOString().slice(0,10);
const base={startTime:month+'-01T00:00:00-03:00',endTime:end+'T23:59:59-03:00',includeCanceled:true,itemsPerPage:100};
let last=0,token,totalPages=1;const rows=[];
try {
 for(let page=1;page<=totalPages;page++){
  if(page>40)throw Error('Pagination safety limit');
  const delay=Math.max(0,last+20000-Date.now());if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
  last=Date.now();
  const url=new URL('https://api.bookeo.com/v2/bookings');
  for(const [k,v] of Object.entries(page===1?base:{pageNavigationToken:token,pageNumber:page}))url.searchParams.set(k,String(v));
  const r=await fetch(url,{headers:{'X-Bookeo-apiKey':process.env.BOOKEO_API_KEY,'X-Bookeo-secretKey':process.env.BOOKEO_SECRET_KEY},signal:AbortSignal.timeout(25000)});
  if(!r.ok)throw Error('Bookeo HTTP '+r.status+'; Retry-After '+r.headers.get('retry-after'));
  const j=await r.json();totalPages=Number(j.info.totalPages||1);token=j.info.pageNavigationToken||token;
  rows.push(...j.data.map(b=>({bookingNumber:b.bookingNumber,startTime:b.startTime,promotion:b.promotionName||null,code:b.promotionCodeInput||null,canceled:b.canceled,accepted:b.accepted,noShow:b.noShow,gross:b.price?.totalGross?.amount,paid:b.price?.totalPaid?.amount,productName:b.productName})));
  console.log(JSON.stringify({page,totalPages,rows:rows.length}));
  if(page<totalPages&&!token)throw Error('Missing pagination token');
 }
 const groups=new Map();
 for(const r of rows){
  const state=r.canceled?'canceled':r.accepted===false?'rejected':'active';
  const key=JSON.stringify([r.promotion,state]);
  if(!groups.has(key))groups.set(key,{promotion:r.promotion,state,reservations:0,grossCents:0});
  const g=groups.get(key);g.reservations++;g.grossCents+=Math.round(Number(r.gross||0)*100);
 }
 await mkdir('.cache/bookeo-promotion-audit',{recursive:true});
 await writeFile('.cache/bookeo-promotion-audit/'+month+'.json',JSON.stringify(rows));
 console.log(JSON.stringify({readOnly:true,month,rows:rows.length,groups:[...groups.values()]},null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
