/* eslint-disable @typescript-eslint/no-require-imports -- Disposable SQL runner. */
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const [psql,database,port='55439'] = process.argv.slice(2);
if (!database?.startsWith('orders_checks_')) throw new Error('Disposable orders_checks_ database required');
const owner='11111111-1111-4111-8111-111111111111';
const foreign='22222222-2222-4222-8222-222222222222';
const resourceId='12345678-1234-4234-8234-123456789abc';
const foreignId='12345678-1234-4234-8234-123456789def';
const literal=value=>"'"+JSON.stringify(value).replaceAll("'","''")+"'::jsonb";
const args=['-h','127.0.0.1','-p',port,'-U','postgres','-d',database,'-At','-v','ON_ERROR_STOP=1','-f','-'];
const prefix=`set role authenticated; select set_config('request.jwt.claim.sub','${owner}',false); `;
function sql(query,authenticate=true) {
  const result=spawnSync(psql,args,{input:(authenticate?prefix:'')+query,encoding:'utf8',env:{...process.env,PGCLIENTENCODING:'UTF8'}});
  if (result.status!==0) throw new Error(result.stderr);
  return result.stdout.trim().split(/\r?\n/).at(-1);
}
let checks=0;
const equal=(actual,expected)=>{assert.deepEqual(actual,expected);checks++;};
const full=()=>JSON.parse(sql('select public.business_database_snapshot();'));
const apply=(generation,operation)=>sql(`select public.business_apply_legacy_resource(${generation},${literal(operation)});`);
async function main() {
  const initial=full();const generation=initial.business.generation;
  const operation={entity:'printers',action:'upsert',id:resourceId,payload:{id:resourceId,name:'Queued printer'}};
  apply(generation,operation);
  equal(full().printers.find(row=>row.id===resourceId).name,'Queued printer');
  apply(generation,{...operation,payload:{id:resourceId,name:'Edited printer'}});
  equal(full().printers.find(row=>row.id===resourceId).name,'Edited printer');
  apply(generation,{entity:'settings',action:'upsert',id:'current',payload:{currency:'RUB'}});
  apply(generation,{entity:'settings',action:'upsert',id:'current',payload:{currency:'USD'}});
  equal(full().settings.length,1);equal(full().settings[0].currency,'USD');
  apply(generation,{entity:'monthly_goals',action:'upsert',id:'2026-10',payload:{month_key:'2026-10',target_amount:10}});
  apply(generation,{entity:'monthly_goals',action:'upsert',id:'2026-10',payload:{month_key:'2026-10',target_amount:20}});
  equal(full().monthly_goals.find(row=>row.month_key==='2026-10').target_amount,20);
  sql(`insert into public.printers values('${foreignId}','${foreign}','Foreign printer');`,false);
  for (const invalid of [
    {...operation,payload:{id:resourceId,name:'Foreign owner',user_id:foreign}},
    {...operation,id:foreignId,payload:{id:foreignId,name:'Collision'}},
    {...operation,entity:'orders'}, {...operation,payload:{id:resourceId,unknown_column:'bad'}},
  ]) { const before=full();assert.throws(()=>apply(generation,invalid),/CROSS_OWNER|INVALID_LEGACY|column .* does not exist/);checks++;equal(full(),before); }
  apply(generation,{entity:'printers',action:'delete',id:foreignId});
  equal(sql(`select name from public.printers where id='${foreignId}';`,false),'Foreign printer');
  const before=full();assert.throws(()=>apply(generation-1,operation),/BUSINESS_GENERATION_CONFLICT/);checks++;equal(full(),before);
  // Real reset owns the advisory lock. The queued write blocks until reset commits,
  // then must reject its old generation, even though client preflight was current.
  const snapshot=full();const command={kind:'restoreBusinessSnapshot',id:'legacy-resource-race-reset',generation,occurredAt:'2026-10-03T12:00:00Z'};
  const reset=spawn(psql,args,{env:{...process.env,PGCLIENTENCODING:'UTF8'}});
  let stderr='';reset.stderr.on('data',chunk=>{stderr+=chunk;});
  const completion=new Promise((resolve,reject)=>reset.on('close',code=>code===0?resolve():reject(new Error(stderr))));
  const locked=new Promise((resolve,reject)=>{
    reset.stdout.on('data',chunk=>{if(String(chunk).includes('RESET_HOLDS_LOCK')) resolve();});
    reset.on('error',reject);reset.on('close',code=>{if(code!==0) reject(new Error(stderr));});
  });
  reset.stdin.end(prefix+`begin; select public.business_restore_snapshot(${snapshot.business.revision},${literal(command)},${literal(snapshot)}); select 'RESET_HOLDS_LOCK'; select pg_sleep(0.5); commit;`);
  await locked;
  assert.throws(()=>apply(generation,{...operation,payload:{id:resourceId,name:'Stale resurrection'}}),/BUSINESS_GENERATION_CONFLICT/);checks++;
  await completion;
  equal(full().printers.find(row=>row.id===resourceId).name,'Edited printer');
  equal(full().business.generation,generation+1);
  equal(sql("select has_function_privilege('anon','public.business_apply_legacy_resource(bigint,jsonb)','execute');",false),'f');
  console.log(`Legacy resource generation SQL checks passed: ${checks} assertions`);
}
main().catch(error=>{console.error(error);process.exitCode=1;});
