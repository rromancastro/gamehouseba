// Explicit one-time historical import. No polling, retries, or per-day loops.
import nextEnv from '@next/env';
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {openDashboardDatabase} from '../app/lib/dashboard/database.mjs';
import {requestBookeo} from '../app/lib/bookeoClient.js';
import {makeSlotPageJob,saveSlotPage} from '../app/lib/dashboard/slotSnapshots.mjs';
nextEnv.loadEnvConfig(process.cwd());
const args=process.argv.slice(2),get=flag=>args.includes(flag)?args[args.indexOf(flag)+1]:null;
const from=get('--from'),through=get('--through'),seed=get('--seed');
const root=new URL('../.cache/bookeo-imports/',import.meta.url);
const throttle=new URL('throttle.json',root);
async function read(file){try{return JSON.parse(await readFile(file,'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}}
async function store(file,value){const tmp=new URL(file.href+'.tmp');await writeFile(tmp,JSON.stringify(value),{mode:0o600});await rename(tmp,file);}
let db,locked=false,calls=0,state,stateFile;
try{
 if(args.length%2||args.some((a,i)=>i%2===0&&!['--from','--through','--seed'].includes(a))||!/^\d{4}-\d{2}-\d{2}$/.test(from||'')||!/^\d{4}-\d{2}-\d{2}$/.test(through||''))throw Error('INVALID_ARGUMENTS');
 const start=new Date(from+'T00:00:00-03:00'),end=new Date(new Date(through+'T00:00:00-03:00').getTime()+86400000-1);
 if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start||end-start>31*86400000||new Date(start.getTime()-3*3600000).toISOString().slice(0,10)!==from||new Date(end.getTime()-3*3600000).toISOString().slice(0,10)!==through)throw Error('INVALID_RANGE_MAX_31_DAYS');
 const base={startTime:start.toISOString(),endTime:end.toISOString(),mode:'backend',itemsPerPage:300};
 db=await openDashboardDatabase();
 const [[lock]]=await db.query("SELECT GET_LOCK(CONCAT(DATABASE(),':bookeo-import'),0) AS acquired");
 if(Number(lock.acquired)!==1)throw Error('ANOTHER_IMPORT_IS_RUNNING');locked=true;
 const [[migration]]=await db.query("SELECT version FROM dashboard_schema_migrations WHERE version='006_slot_historical_imports.sql'");
 if(!migration)throw Error('RUN_DB_MIGRATE_FIRST');
 const folder=new URL('slots-'+from+'_'+through+'/',root);await mkdir(folder,{recursive:true,mode:0o700});
 stateFile=new URL('state.json',folder);state=await read(stateFile)||{version:1,from,through,status:'running',page:1,token:null,totalPages:null,snapshotId:null};
 if(state.from!==from||state.through!==through)throw Error('CACHE_RANGE_MISMATCH');
 const [[previous]]=state.snapshotId?await db.execute('SELECT status FROM dashboard_slot_snapshots WHERE snapshot_id=?',[state.snapshotId]):[[]];
 if(previous?.status==='completed'){
  state.status='completed';await store(stateFile,state);
  console.log('Rango '+from+' al '+through+': ya importado; 0 consultas.');
 }else if(state.status==='completed'){
  throw Error('COMPLETED_CACHE_DATABASE_MISMATCH');
 }else{
  if(seed){
   const original=JSON.parse(await readFile(seed,'utf8'));
   if(Date.parse(original.query?.startTime)!==start.getTime()||Date.parse(original.query?.endTime)!==end.getTime()||original.query?.mode!=='backend')throw Error('SEED_SCOPE_MISMATCH');
   const file=new URL('page-1.json',folder);
   if(!await read(file))await store(file,{payload:original.payload,capturedAt:typeof original.capturedAt==='number'?original.capturedAt:Date.parse(original.capturedAt)});
  }
  console.log('Slots '+from+' al '+through+': secuencial, pausa mínima 20s, máximo 20 páginas, sin reintentos.');
  for(let page=state.page;page<=20;page++){
   const file=new URL('page-'+page+'.json',folder);let saved=await read(file);
   if(!saved){
    const remaining=Math.max(0,Number((await read(throttle))?.nextAllowedAt||0)-Date.now());
    if(remaining>60000)throw Error('BOOKEO_COOLDOWN_ACTIVE');
    if(remaining){console.log('Pausa antes de la siguiente consulta.');await new Promise(r=>setTimeout(r,remaining));}
    if(page>1&&!state.token)throw Error('MISSING_PAGE_TOKEN');
    const query=page===1?base:{pageNavigationToken:state.token,pageNumber:page};
    await store(throttle,{nextAllowedAt:Date.now()+20000});calls++;
    let payload;
    try{payload=await requestBookeo('/availability/slots',{query,captureDashboard:false,signal:AbortSignal.timeout(30000)});}
    catch(error){if(error.status===429)await store(throttle,{nextAllowedAt:Date.now()+Math.max(60,Number(error.retryAfter)||60)*1000});throw error;}
    saved={payload,capturedAt:Date.now()};await store(file,saved);
   }else console.log('Página '+page+': respuesta local, sin consulta.');
   const query=page===1?base:{...base,pageNumber:page,pageNavigationToken:state.token};
   const job=makeSlotPageJob(query,saved.payload,saved.capturedAt,{historical:true});
   if(!job)throw Error('INVALID_SAVED_SLOT_PAGE');
   if(job.slotPage.totalPages>20)throw Error('PAGE_BUDGET_REACHED');
   if(state.snapshotId&&state.snapshotId!==job.slotPage.snapshotId)throw Error('PAGE_GENERATION_MISMATCH');
   state.snapshotId=job.slotPage.snapshotId;state.totalPages=job.slotPage.totalPages;
   state.token=saved.payload.info?.pageNavigationToken||state.token;
   const result=await saveSlotPage(db,job);
   console.log('Página '+page+'/'+state.totalPages+': '+job.slotPage.slots.length+' slots; '+result+'.');
   state.page=page+1;state.status=page>=state.totalPages?'completed':'running';state.errorCode=null;
   await store(stateFile,state);
   if(state.status==='completed')break;
  }
  console.log('Estado: '+state.status+'. Consultas a Bookeo en esta ejecución: '+calls);
 }
}catch(error){
 const code=error.status?'HTTP_'+error.status:error.code||error.message||'IMPORT_FAILED';
 console.error('Importación detenida: '+code+'. Sin más consultas.');
 if(state&&stateFile){state.status='paused';state.errorCode=code;await store(stateFile,state).catch(()=>{});}
 process.exitCode=1;
}finally{if(db){try{if(locked)await db.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(),':bookeo-import'))");}finally{await db.end();}}}
