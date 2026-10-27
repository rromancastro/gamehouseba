import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {SourceTextModule,SyntheticModule} from 'node:vm';
import {buildDashboardReport} from '../app/lib/dashboard/report.mjs';

test('target updates require authorization, validate input and commit the revision with the setting',async()=>{
  let authorized=false,fail=false;
  const calls=[];
  const connection={beginTransaction:async()=>calls.push('begin'),execute:async(sql,args)=>{calls.push(args);if(fail)throw Error('database');},commit:async()=>calls.push('commit'),rollback:async()=>calls.push('rollback'),release:()=>calls.push('release')};
  const mocks={
    '@/app/lib/dashboardSession':{getDashboardUser:async()=>authorized?{email:'gamehouse@admin.com'}:null},
    '@/app/lib/dashboard/database.mjs':{getDashboardDatabasePool:()=>({getConnection:async()=>connection})},
    '@/app/lib/dashboard/revision.mjs':{bumpReportRevision:async()=>calls.push('revision')},
  };
  const module=new SourceTextModule(await readFile(new URL('../app/dashboard/actions.js',import.meta.url),'utf8'));
  await module.link(async name=>{const values=mocks[name];const mock=new SyntheticModule(Object.keys(values),function(){for(const [k,v] of Object.entries(values))this.setExport(k,v);});await mock.link(()=>{});await mock.evaluate();return mock;});
  await module.evaluate();const save=module.namespace.saveRoomTarget;
  assert.ok((await save(200)).error);assert.deepEqual(calls,[]);
  authorized=true;
  for(const value of [0,-1,1.5,100001,NaN,'200',null])assert.ok((await save(value)).error);
  assert.deepEqual(calls,[]);
  assert.deepEqual(await save(200),{saved:true});
  assert.deepEqual(calls,['begin',[200],'revision','commit','release']);
  calls.length=0;fail=true;assert.ok((await save(250)).error);
  assert.deepEqual(calls,['begin',[250],'rollback','release']);
});

test('persisted target drives summary progress, remaining amount and annual target',()=>{
  const report=buildDashboardReport({rows:[],products:[],runs:[],monthlyRoomTarget:200,now:new Date('2026-10-27T15:00:00Z')});
  assert.equal(report.summary.target,200);
  assert.equal(JSON.stringify(report).includes('"target":143'),false);
});
