/* eslint-disable @typescript-eslint/no-require-imports -- The isolated reproduction requires CommonJS require.cache and TS require hooks. */
const fs=require('node:fs');const path=require('node:path');const ts=require('typescript');const Module=require('node:module');
const root=path.resolve(__dirname,'../../..');
const originalResolve=Module._resolveFilename;
Module._resolveFilename=function(spec,parent,...rest){if(spec.startsWith('@/'))spec=path.join(root,'src',spec.slice(2));return originalResolve.call(this,spec,parent,...rest);};
for(const extension of ['.ts','.tsx'])require.extensions[extension]=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
class MemoryStorage{constructor(){this.values=new Map();}getItem(k){return this.values.get(k)??null;}setItem(k,v){this.values.set(k,v);}removeItem(k){this.values.delete(k);}}
const storage=new MemoryStorage();global.localStorage=storage;global.window={localStorage:storage,dispatchEvent(){},crypto:global.crypto};
let resolveRead;const gate=new Promise(resolve=>{resolveRead=resolve;});
const client={auth:{getUser:async()=>({data:{user:{id:'user-a'}},error:null})},from:()=>({select:()=>({order:async()=>{await gate;return{data:[{id:'filament-a',user_id:'user-a',name:'Private material of A',weight_g:1000,price:1000}],error:null};}})})};
const clientPath=path.join(root,'src/lib/supabase/client.ts');require.cache[clientPath]={id:clientPath,filename:clientPath,loaded:true,exports:{createClient:()=>client}};
(async()=>{
 const scope=require(path.join(root,'src/shared/lib/storageScope.ts'));const db=require(path.join(root,'src/shared/api/db.ts'));
 scope.setStorageScope('user-a');const request=db.getFilaments();await new Promise(resolve=>setImmediate(resolve));
 scope.setStorageScope('user-b');resolveRead();await request;
 const leaked=storage.getItem('3d_calc_filaments::user:user-b');
 const output={lateCloudResponseWritesIntoNewAccount:{confirmed:Boolean(leaked?.includes('filament-a')),cacheOfB:JSON.parse(leaked)}};
 const {recalculateAllProducts}=require(path.join(root,'src/features/calculate-cost/model/calculate.ts'));
 const {createProductionRecipe}=require(path.join(root,'src/shared/lib/productionRecipe.ts'));
 const {emptyFoundationState}=require(path.join(root,'src/shared/lib/foundationStorage.ts'));
 const filament={id:'f1',name:'PLA',weight_g:1000,price:1000};const printer={id:'p1',name:'Printer',power_w:100,price:10000,lifespan_hours:1000};
 const single={id:'single',name:'Updated part',type:'single',weight_g:200,hours:4,minutes:0,quantity:1,filament_id:'f1',filament_name:'PLA',printer_id:'p1',printer_name:'Printer',base_cost:200,final_price:400};
 const assembly={id:'assembly',name:'Assembly',type:'assembly',weight_g:0,hours:0,minutes:0,quantity:1,filament_name:'',printer_name:'',base_cost:100,final_price:200,is_owner_labor:true,assembly_labor_minutes:0,assembly_parts:[{id:'part',product_id:'single',name:'Old part',filament_id:'f1',filament_name:'PLA',printer_id:'p1',printer_name:'Printer',weight_g:100,hours:2,minutes:0,quantity:1,base_cost:100,final_price:200}]};
 const recalculated=recalculateAllProducts([single,assembly],[filament],[printer],null,['single']);
 const state=emptyFoundationState('user-a');state.variants=[{id:'f1',legacy_filament_id:'f1',name:'PLA',average_cost_per_g:1}];
 const recipe=createProductionRecipe(recalculated[1],state,recalculated,[filament],[printer],null);
 output.assemblyResourceMismatch={catalogPartWeight:recalculated[1].assembly_parts[0].weight_g,recipeGrams:recipe.materials[0].grams_per_unit,catalogPartHours:recalculated[1].assembly_parts[0].hours,sourcePartHours:single.hours};
 const {getOrderProductionMetrics}=require(path.join(root,'src/widgets/Stats/helpers/statsCalculator.ts'));
 output.assemblyResourceMismatch.orderStats=getOrderProductionMetrics({items:[{archived:false,production_quantity:1,quantity:1,snapshot:{recipe}}]},new Map());
 client.auth.getUser=async()=>({data:{user:null},error:{status:401,message:'Invalid token'}});
 const unauthorizedSave=await db.saveFilament({name:'Saved with invalid auth',weight_g:1000,price:100});
 output.authFailureTreatedAsOffline={confirmed:Boolean(unauthorizedSave.id),returnedName:unauthorizedSave.name,storedInActiveScope:storage.getItem('3d_calc_filaments::user:user-b')?.includes('Saved with invalid auth')};
 fs.writeFileSync(path.join(__dirname,'reproduce.json'),JSON.stringify(output,null,2));console.log(JSON.stringify(output,null,2));
 if(process.env.AUDIT_OMITTED_TEST==='true')require(path.join(root,'tests/table-scroll-helper.test.ts'));
})().catch(e=>{console.error(e);process.exitCode=1;});
