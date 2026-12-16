/* Pure data rules shared by the browser and tests. Legacy skin:* keys remain in place. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.SkinCore=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const VERSION=6, prefix='skin:', day=/^skin:\d{4}-\d{2}-\d{2}$/;
const clone=x=>JSON.parse(JSON.stringify(x));
function parse(raw,fallback){if(raw==null)return fallback;try{return JSON.parse(raw)}catch{return fallback}}
function snapshot(store){const out={};for(let i=0;i<store.length;i++){const k=store.key(i);if(k&&k.startsWith(prefix)&&k!=='skin:lastBackup')out[k]=store.getItem(k)}return out}
function validBackup(j){if(!j||j.app!=='umyvanie'||![1,2].includes(j.v)||!j.data||typeof j.data!=='object'||Array.isArray(j.data))throw Error('Неверный формат копии');const data={};for(const [k,v] of Object.entries(j.data)){if(!k.startsWith(prefix)||typeof v!=='string')throw Error('Недопустимый ключ или значение');if(k==='skin:cfg'||k==='skin:products'||k.startsWith('skin:diary:')||day.test(k)){const p=parse(v,null);if(!p||typeof p!=='object'||(k==='skin:products'?!Array.isArray(p):Array.isArray(p)))throw Error('Повреждённые данные: '+k)}data[k]=v}return data}
function stripZone(s){return s.replace(/\s+на\s+(лоб|нос|щёки|подбородок|всё лицо|лицо).*/i,'').trim()}
function splitProducts(value){
 /* Keep decimal commas like 0,1% intact; only split product lists. */
 return String(value||'').replace(/(\d),(\d)/g,'$1\uE000$2').split(/\s*,\s*/)
  .map(s=>stripZone(s.replace(/\uE000/g,','))).filter(Boolean)
}
function legacyCommaSplit(value){
 return String(value||'').split(/\s*,\s*/).map(stripZone).filter(Boolean)
}
function mergeProductRecords(keeper,donor){
 if(!keeper||!donor||keeper===donor)return false;
 let changed=false;
 const stepIds=new Set([...(keeper.stepIds||[]),...(donor.stepIds||[])]);
 if(stepIds.size!==(keeper.stepIds||[]).length){keeper.stepIds=[...stepIds];changed=true}
 /* Keep an explicit trackCalendar=false on the keeper card. */
 if(typeof keeper.trackCalendar!=='boolean'&&donor.trackCalendar===true){keeper.trackCalendar=true;changed=true}
 for(const field of ['brand','category','opened','pao','remaining','status','shop','notes','expiry','volume','purpose','ingredients','usage','batch','manufactured','shelfMonths']){
  if((keeper[field]===''||keeper[field]==null)&&donor[field]!==''&&donor[field]!=null){keeper[field]=donor[field];changed=true}
 }
 return true;
}
function isLegacyDecimalFragment(fullName,fragName){
 const parts=legacyCommaSplit(fullName);
 return parts.length>=2&&parts.some(part=>keyFor(part)===keyFor(fragName));
}
function stripConcentration(name){
 return String(name||'').replace(/\s+\d+(?:[.,]\d+)?\s*%\s*$/u,'').trim();
}
function isConcentrationShortOf(shortName,fullName){
 if(!shortName||!fullName)return false;
 if(keyFor(shortName)===keyFor(fullName))return false;
 if(!/\d+(?:[.,]\d+)?\s*%\s*$/u.test(String(fullName).trim()))return false;
 return keyFor(stripConcentration(fullName))===keyFor(shortName);
}
function repairDecimalSplitProducts(products,steps){
 if(!Array.isArray(products)||!products.length)return false;
 const byName=new Map(products.map(p=>[keyFor(p.name),p]));
 const remove=new Set();
 let changed=false;
 function absorb(keeper,frag){
  if(!keeper||!frag||keeper===frag||remove.has(frag))return;
  mergeProductRecords(keeper,frag);
  remove.add(frag);changed=true;
  byName.delete(keyFor(frag.name));
 }
 function keeperFor(fullName,frags){
  let keeper=byName.get(keyFor(fullName));
  if(!keeper){
   keeper=frags.find(p=>p&&!remove.has(p));
   if(!keeper)return null;
   if(keyFor(keeper.name)!==keyFor(fullName)){byName.delete(keyFor(keeper.name));keeper.name=fullName;byName.set(keyFor(fullName),keeper);changed=true}
  }
  return keeper;
 }
 // Repair from step prod/next fields that decimal-split under the old parser.
 for(const step of steps||[]){
  for(const field of ['prod','next']){
   const raw=step[field];
   if(!raw||!/\d,\d/.test(raw))continue;
   const correct=splitProducts(raw), broken=legacyCommaSplit(raw);
   if(broken.length<2||broken.length<=correct.length)continue;
   for(const fullName of correct){
    const parts=legacyCommaSplit(fullName);
    if(parts.length<2)continue;
    const frags=parts.map(n=>byName.get(keyFor(n))).filter(p=>p&&(p.stepIds||[]).includes(step.id));
    const keeper=keeperFor(fullName,frags);
    if(!keeper)continue;
    // One fragment beside the full name is enough when linked to this step.
    for(const part of parts){
     const frag=byName.get(keyFor(part));
     if(!frag||frag===keeper||remove.has(frag))continue;
     if((frag.stepIds||[]).includes(step.id))absorb(keeper,frag);
    }
   }
  }
 }
 // Repair when a full decimal name already exists beside its old fragments.
 for(const product of [...products]){
  if(remove.has(product)||!/\d,\d/.test(product.name||''))continue;
  const parts=legacyCommaSplit(product.name);
  if(parts.length<2)continue;
  for(const part of parts){
   const frag=byName.get(keyFor(part));
   if(!frag||frag===product||remove.has(frag))continue;
   if(!isLegacyDecimalFragment(product.name,frag.name))continue;
   const shared=(frag.stepIds||[]).some(id=>(product.stepIds||[]).includes(id));
   // Empty stepIds alone is not enough: keep unrelated manual cards.
   if(shared)absorb(product,frag);
  }
 }
 // Exact same name + shared step: fragment renamed to full name beside existing card.
 const byExact=new Map();
 for(const p of products){
  if(remove.has(p))continue;
  const k=keyFor(p.name);
  const group=byExact.get(k)||[];group.push(p);byExact.set(k,group);
 }
 for(const group of byExact.values()){
  if(group.length<2)continue;
  const linked=group.filter(p=>(p.stepIds||[]).length&&group.some(o=>o!==p&&(o.stepIds||[]).some(id=>(p.stepIds||[]).includes(id))));
  if(linked.length<2)continue;
  const ideal=productId(linked[0].name);
  const keeper=linked.find(p=>p.id===ideal)||linked[0];
  for(const p of linked){
   if(p===keeper||remove.has(p))continue;
   absorb(keeper,p);
  }
 }
 if(!remove.size)return changed;
 const kept=products.filter(p=>!remove.has(p));
 products.length=0;products.push(...kept);
 return true;
}
function keyFor(name){return name.toLocaleLowerCase('ru').replace(/\s+/g,' ').trim()}
function productId(name){let h=2166136261;for(const c of keyFor(name)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return 'p'+(h>>>0).toString(36)}
function category(step){const s=(step.name+' '+(step.zone||'')).toLowerCase();if(/spf/.test(s))return 'SPF';if(/сыворот/.test(s))return 'Сыворотка';if(/умы|мицел|wash/.test(s))return 'Очищение';if(/адапал|дифферин/.test(s))return 'Адапален';if(/глаз|век|eye/.test(s))return 'Для глаз';if(/крем/.test(s))return 'Крем';return 'Другое'}
const VITAMIN_C_ID='am-vitamin-c', ARENCIA='Arencia Vitamin C Booster Shot';
const weekdays=[1,2,3,4,5,6,0];

function dateIndex(date){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return NaN;
 const time=Date.parse(date+'T00:00:00Z');
 return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===date?time/86400000:NaN;
}
function scheduled(schedule,date){
 if(!schedule||schedule.mode==='daily')return true;
 const index=dateIndex(date);
 if(schedule.mode==='alternate'){
  const elapsed=index-dateIndex(schedule.start);
  return elapsed>=0&&elapsed%2===0;
 }
 if(schedule.mode==='weekdays')return Array.isArray(schedule.days)&&schedule.days.includes(((index+4)%7+7)%7);
 return true;
}
function careAvailability(step,date,{rest,lashMaintenance}){
 if(step.hidden||!scheduled(step.schedule,date))return 'hidden';
 if(lashMaintenance&&(step.lash==='am'||step.lash==='pm'&&!scheduled({mode:'weekdays',days:[1,3,5]},date)))return 'hidden';
 if(rest&&step.adOnly)return 'hidden';
 return rest&&step.id==='pm-adapalene'?'rest':'due';
}
function careCompletion(record,group){
 const value=record['_'+group];
 if(value===null)return null;
 return value===undefined?undefined:!!value;
}

function vitaminReplacement(cfg){
 return [...Object.entries(cfg.steps||{}),...(Array.isArray(cfg.custom)?cfg.custom:[]).map(s=>[s.id,s])]
  .find(([id,step])=>id!==VITAMIN_C_ID&&step?.personalVitaminC)?.[0];
}
function stepDefaults(defaults,cfg){
 return vitaminReplacement(cfg)?defaults.filter(step=>step.id!==VITAMIN_C_ID):defaults;
}
function coalesceVitaminProduct(products,cfg){
 const expectedName=keyFor(ARENCIA);
 const matches=products.filter(p=>typeof p?.name==='string'&&keyFor(p.name)===expectedName);
 if(!matches.length)return products;
 // Preserve a manually created card's identity and metadata when a default card also exists.
 const defaultId=productId(ARENCIA);
 const primary=matches.find(p=>p.id!==defaultId)||matches[0];
 const duplicate=matches.find(p=>p.id===defaultId&&p!==primary);
 const replacement=vitaminReplacement(cfg);
 const ids=[...(primary.stepIds||[]),...(duplicate?.stepIds||[])];
 const stepIds=[...new Set(ids.map(id=>id===VITAMIN_C_ID&&replacement?replacement:id))];
 if(!duplicate&&JSON.stringify(stepIds)===JSON.stringify(primary.stepIds))return products;
 const status=primary.status==='planned'&&duplicate?.status==='using'?'using':primary.status;
 return products.filter(p=>p!==duplicate).map(p=>p===primary?{...primary,status,stepIds}:p);
}
function normalizeBackupData(data,defaults){
 const products=parse(data['skin:products'],null);
 if(!Array.isArray(products))return data;
 const cfg=parse(data['skin:cfg'],{})||{};
 const copy=clone(products);
 /* Decimal-split always; Differin short only after confirmed merge marker in cfg. */
 const steps=Array.isArray(defaults)?configuredSteps(defaults,cfg):[];
 repairDecimalSplitProducts(copy,steps);
 absorbConfirmedDifferinMerges(copy,cfg);
 const normalized=coalesceVitaminProduct(copy,cfg);
 return {...data,'skin:products':JSON.stringify(normalized)};
}
function configuredSteps(defaults,cfg){
 return stepDefaults(defaults,cfg).map(d=>Object.assign({},d,(cfg.steps||{})[d.id]||{}))
  .concat(Array.isArray(cfg.custom)?cfg.custom:[]);
}
function updateVitaminC(cfg,products,defaults){
 const vitamin=defaults.find(d=>d.id===VITAMIN_C_ID);
 if(!vitamin)return false;
 const vitaminOverride=cfg.steps?.[vitamin.id];
 const legacy=vitaminOverride&&!vitaminOverride.personalVitaminC
  ? {...vitamin,...vitaminOverride}
  : configuredSteps(defaults,cfg).find(step=>step.id!==vitamin.id&&!step.personalVitaminC&&
  (/витамин(?:ом|а)?\s*[cс](?![a-zа-я])|vit(?:amin)?\.?\s*c(?![a-z])|ascorb|аскорбин/i.test([step.name,step.prod,step.next].join(' '))||
    products.some(p=>p.status==='planned'&&p.stepIds?.includes(step.id)&&/arencia vitamin c/i.test(p.name)))&&
  (step.planned||step.hidden||!step.prod&&step.next||products.some(p=>p.status==='planned'&&p.stepIds?.includes(step.id))));
 if(!legacy)return false;

 const oldNames=new Set(splitProducts(legacy.next).concat(splitProducts(legacy.prod)).map(keyFor));
 for(const p of products){
  if(keyFor(p.name)!==keyFor(ARENCIA)&&oldNames.has(keyFor(p.name))&&p.stepIds?.includes(legacy.id)){
   p.stepIds=p.stepIds.filter(id=>id!==legacy.id);
   if(p.status==='planned'&&!p.stepIds.length)p.status='archive';
  }
 }
 const custom=Array.isArray(cfg.custom)?cfg.custom.find(step=>step.id===legacy.id):null;
 const overrides=cfg.steps||(cfg.steps={});
 Object.assign(custom||(overrides[legacy.id]||={}),vitamin,{id:legacy.id,personalVitaminC:true,next:'',opened:'',pao:0,lash:null,adOnly:false,kind:null,opt:false});
 const order=cfg.order||(cfg.order={});
 if(Array.isArray(order.pm))order.pm=order.pm.filter(id=>id!==legacy.id);
 if(Array.isArray(order.am))order.am=order.am.filter(id=>id!==legacy.id&&id!==vitamin.id);
 return true;
}
function ensureDefaultTracking(products){
 let changed=false;
 for(const p of products){
  if(typeof p.trackCalendar==='boolean')continue;
  if((p.stepIds||[]).includes('pm-adapalene')){p.trackCalendar=true;changed=true}
 }
 return changed;
}
function trackedProducts(products){return (products||[]).filter(p=>p&&p.trackCalendar)}
function productStepStates(product,care,stepsById,date,ctx){
 const out=[];
 for(const id of product.stepIds||[]){
  const step=stepsById[id];
  if(!step)continue;
  const availability=careAvailability(step,date,ctx||{});
  out.push({id,availability,due:availability==='due',applied:!!care?.[id]});
 }
 return out;
}
function productDayMark(states){
 if(states.some(s=>s.applied))return 'on';
 if(states.some(s=>s.due))return 'plan';
 return '';
}
function productTrackingStats(store,product,stepsById,today,range,ctxForDate){
 let planned=0,done=0,missed=0,offPlan=0;
 const span=Math.max(1,range|0);
 for(let i=span-1;i>=0;i--){
  const d=new Date(today+'T12:00:00');d.setDate(d.getDate()-i);
  const date=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const care=parse(store.getItem('skin:'+date),{})||{};
  const ctx=typeof ctxForDate==='function'?ctxForDate(date,care):{};
  const states=productStepStates(product,care,stepsById,date,ctx);
  for(const s of states){
   if(s.due){
    if(date<today){planned++;if(s.applied)done++;else missed++}
    else if(date===today&&s.applied){planned++;done++}
   }else if(s.applied&&date<=today)offPlan++;
  }
 }
 return {planned,done,missed,offPlan,adherence:planned?Math.round(done*100/planned):null};
}
function syncProducts(products,steps){
 const byName=new Map(products.map(p=>[keyFor(p.name),p]));
 let changed=false;
 for(const step of steps)for(const [field,status] of [['prod',step.planned?'planned':'using'],['next','planned']]){
  for(const name of splitProducts(step[field])){
   let product=byName.get(keyFor(name));
   if(!product){
    product={id:productId(name),name,brand:name.split(/\s+/)[0],category:category(step),opened:status==='using'?step.opened||'':'',pao:status==='using'?Number(step.pao)||0:0,remaining:'',status,shop:'',stepIds:[]};
    products.push(product);byName.set(keyFor(name),product);changed=true;
   }
   if(status==='using'&&product.status==='planned'){product.status='using';changed=true}
   if(!product.stepIds?.includes(step.id)){(product.stepIds||=[]).push(step.id);changed=true}
  }
 }
 return changed;
}
function migrate(store,defaults){
 const old=Number(store.getItem('skin:schemaVersion')||0);
 const products=parse(store.getItem('skin:products'),[]);
 if(old>=VERSION){
  if(!Array.isArray(products))return {changed:false,products};
  const cfg=parse(store.getItem('skin:cfg'),{})||{};
  const list=products;
  const steps=configuredSteps(defaults,cfg);
  let repaired=repairDecimalSplitProducts(list,steps);
  repaired=absorbConfirmedDifferinMerges(list,cfg)||repaired;
  if(repaired){
   ensureDefaultTracking(list);
   store.setItem('skin:products',JSON.stringify(coalesceVitaminProduct(list,cfg)));
   return {changed:true,products:list};
  }
  return {changed:false,products};
 }
 const cfg=parse(store.getItem('skin:cfg'),null);
 if(store.getItem('skin:cfg')&&(!cfg||typeof cfg!=='object'||Array.isArray(cfg)))throw Error('Повреждённые настройки: миграция остановлена');
 if(!Array.isArray(products))throw Error('Повреждённая косметичка');
 const safeCfg=cfg||{}, safeProducts=clone(products);
 const cfgChanged=updateVitaminC(safeCfg,safeProducts,defaults);
 const steps=configuredSteps(defaults,safeCfg);
 // A pre-existing cosmetics bag may contain intentionally removed default products.
 syncProducts(safeProducts,old<2?steps:steps.filter(step=>step.id===VITAMIN_C_ID||step.personalVitaminC));
 store.setItem('skin2:safety:migration',JSON.stringify({app:'umyvanie',v:1,data:snapshot(store),saved:new Date().toISOString()}));
 if(cfgChanged)store.setItem('skin:cfg',JSON.stringify(safeCfg));
 ensureDefaultTracking(safeProducts);
 repairDecimalSplitProducts(safeProducts,steps);
 absorbConfirmedDifferinMerges(safeProducts,safeCfg);
 ensureDefaultTracking(safeProducts);
 const normalized=coalesceVitaminProduct(safeProducts,safeCfg);
 store.setItem('skin:products',JSON.stringify(normalized));
 store.setItem('skin:schemaVersion',String(VERSION));
 return {changed:true,products:normalized};
}
function reconcileProducts(store,defaults,stepId){
 const cfg=parse(store.getItem('skin:cfg'),{})||{},products=parse(store.getItem('skin:products'),[]);
 if(!Array.isArray(products))throw Error('Повреждённая косметичка');
 const steps=configuredSteps(defaults,cfg);
 const scoped=stepId?steps.filter(step=>step.id===stepId):steps;
 let changed=syncProducts(products,scoped);
 if(repairDecimalSplitProducts(products,steps))changed=true;
 if(absorbConfirmedDifferinMerges(products,cfg))changed=true;
 if(ensureDefaultTracking(products))changed=true;
 if(changed)store.setItem('skin:products',JSON.stringify(products));
 return products;
}
// Upgrade legacy settings before merging so a newer local schema version cannot mask them.
function upgradeBackupData(data,defaults){
 if(!data['skin:cfg']||Number(data['skin:schemaVersion'])>=VERSION)return data;
 const entries=new Map(Object.entries(data)), keys=[...entries.keys()];
 const store={
  length:keys.length,
  key:i=>keys[i],
  getItem:key=>entries.get(key)??null,
  setItem:(key,value)=>{if(key.startsWith(prefix))entries.set(key,value)}
 };
 migrate(store,defaults);
 return Object.fromEntries(entries);
}
function object(value){return value!==null&&typeof value==='object'&&!Array.isArray(value)}
function mergeConfig(local,incoming,conflicts,path){
 const result={...local};
 for(const [key,value] of Object.entries(incoming)){
  const field=path+' / '+key;
  if(!Object.hasOwn(result,key)){result[key]=value;continue}
  if(JSON.stringify(result[key])===JSON.stringify(value))continue;
  if(key==='custom'&&Array.isArray(result[key])&&Array.isArray(value)){
   const steps=new Map(result[key].map(step=>[step.id,step]));
   for(const step of value){
    steps.set(step.id,steps.has(step.id)?mergeConfig(steps.get(step.id),step,conflicts,field+' / '+step.id):step);
   }
   result[key]=[...steps.values()];
  }else if(key!=='schedule'&&object(result[key])&&object(value)){
   result[key]=mergeConfig(result[key],value,conflicts,field);
  }else conflicts.push(field);
 }
 return result;
}
function mergeData(local,incoming,defaults){const out={...local},conflicts=[];for(const [k,v] of Object.entries(incoming)){if(!(k in out)){out[k]=v;continue}if(out[k]===v)continue;
 if(k==='skin:cfg'){
  out[k]=JSON.stringify(mergeConfig(parse(out[k],{}),parse(v,{}),conflicts,k));continue;
 }
 if(k==='skin:products'){const a=parse(out[k],[]),b=parse(v,[]);if(Array.isArray(a)&&Array.isArray(b)){const map=new Map(a.map(p=>[p.id,p]));for(const p of b){if(!map.has(p.id))map.set(p.id,p);else if(JSON.stringify(map.get(p.id))!==JSON.stringify(p))conflicts.push(k+' / '+p.name)}out[k]=JSON.stringify([...map.values()]);continue}}
 if(day.test(k)||k.startsWith('skin:diary:')){const a=parse(out[k],{}),b=parse(v,{});if(a&&b&&typeof a==='object'&&typeof b==='object'){for(const [f,x] of Object.entries(b)){if(!(f in a))a[f]=x;else if(JSON.stringify(a[f])!==JSON.stringify(x))conflicts.push(k+' / '+f)}out[k]=JSON.stringify(a);continue}}
 conflicts.push(k)}return {data:normalizeBackupData(out,defaults),conflicts}}
function analytics(store,now,range){const dates=[],points=[];let applied=0,done=0,possible=0,careDays=0;for(let i=range-1;i>=0;i--){const d=new Date(now+'T12:00:00');d.setDate(d.getDate()-i);const k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');const skin=parse(store.getItem('skin:diary:'+k),{}),care=parse(store.getItem('skin:'+k),{});dates.push(k);if(skin&&skin.s)points.push({date:k,score:skin.s,irritation:(skin.t||[]).some(t=>['покраснение','жжение','стянуто'].includes(t))?1:0,peeling:(skin.t||[]).includes('шелушится')?1:0});if(care&&care['pm-adapalene'])applied++;if(care&&Object.keys(care).some(x=>!x.startsWith('_'))){careDays++;for(const group of ['am','pm']){const value=careCompletion(care,group);if(value!==null){possible++;done+=Number(!!value)}}}}return {dates,points,applied,careDays,adapaleneFrequency:careDays?Math.round(applied/careDays*100):null,completion:possible?Math.round(done/possible*100):null}}

function productFieldConflicts(a,b){
 const fields=[];
 if(a.status&&b.status&&a.status!==b.status)fields.push('status');
 if(typeof a.trackCalendar==='boolean'&&typeof b.trackCalendar==='boolean'&&a.trackCalendar!==b.trackCalendar)fields.push('trackCalendar');
 for(const field of ['opened','pao','expiry','brand','volume','batch','manufactured','shelfMonths','remaining','shop','notes','purpose','ingredients','usage']){
  const av=a[field],bv=b[field];
  if(av!==''&&av!=null&&bv!==''&&bv!=null&&String(av)!==String(bv))fields.push(field);
 }
 return fields;
}
function differinDuplicatePairs(products){
 const list=(products||[]).filter(Boolean),pairs=[],used=new Set();
 for(const short of list){
  if(used.has(short))continue;
  if(/\d+(?:[.,]\d+)?\s*%\s*$/u.test(String(short.name||'').trim()))continue;
  if(!(short.stepIds||[]).includes('pm-adapalene')||!/дифферин/i.test(short.name||''))continue;
  const fulls=list.filter(p=>p!==short&&!used.has(p)&&(p.stepIds||[]).includes('pm-adapalene')&&/дифферин/i.test(p.name||'')&&isConcentrationShortOf(short.name,p.name));
  if(fulls.length!==1)continue;
  const full=fulls[0];
  used.add(short);used.add(full);
  pairs.push({short,full,keeper:full,donor:short,conflicts:productFieldConflicts(short,full)});
 }
 return pairs;
}
function rewriteStepProductName(cfg,fromName,toName){
 if(!cfg||typeof cfg!=='object'||!fromName||!toName)return false;
 const from=keyFor(fromName);let changed=false;
 function rewrite(raw){
  const parts=splitProducts(raw);let hit=false;
  const next=parts.map(n=>{if(keyFor(n)===from){hit=true;return toName}return n});
  return hit?next.join(', '):null;
 }
 function touch(step){
  if(!step||typeof step!=='object')return;
  for(const field of ['prod','next']){
   if(!step[field])continue;const v=rewrite(step[field]);if(v!=null){step[field]=v;changed=true}
  }
 }
 for(const step of Object.values(cfg.steps||{}))touch(step);
 if(Array.isArray(cfg.custom))for(const step of cfg.custom)touch(step);
 return changed;
}
function recordDifferinMerge(cfg,keeperId,donorId,donorName){
 if(!cfg||typeof cfg!=='object'||!keeperId)return false;
 let changed=false;
 if(donorId&&donorId!==keeperId){
  cfg.differinMerged=Object.assign({},cfg.differinMerged||{},{[donorId]:keeperId});
  changed=true;
 }
 if(donorName){
  const key=keyFor(donorName);
  if(!cfg.differinMergedNames||cfg.differinMergedNames[key]!==keeperId){
   cfg.differinMergedNames=Object.assign({},cfg.differinMergedNames||{},{[key]:keeperId});
   changed=true;
  }
 }
 return changed;
}
function absorbConfirmedDifferinMerges(products,cfg){
 if(!Array.isArray(products)||!products.length||!cfg)return false;
 let changed=false;
 const map=cfg.differinMerged;
 if(map&&typeof map==='object'){
  for(const [donorId,keeperId] of Object.entries(map)){
   if(!donorId||!keeperId||donorId===keeperId)continue;
   const donor=products.find(p=>p.id===donorId);
   if(!donor)continue;
   const keeper=products.find(p=>p.id===keeperId);
   if(!keeper||keeper===donor)continue;
   mergeProductRecords(keeper,donor);
   products.splice(products.indexOf(donor),1);
   changed=true;
  }
 }
 const byName=cfg.differinMergedNames;
 if(byName&&typeof byName==='object'){
  for(const [nameKey,keeperId] of Object.entries(byName)){
   if(!nameKey||!keeperId)continue;
   /* Same legacy id may appear twice; prefer the concentrated full card. */
   const withId=products.filter(p=>p.id===keeperId);
   const keeper=withId.find(p=>keyFor(p.name)!==nameKey&&/\d+(?:[.,]\d+)?\s*%\s*$/u.test(String(p.name||'').trim()))
    ||withId.find(p=>keyFor(p.name)!==nameKey)
    ||withId[0];
   if(!keeper)continue;
   /* Name alone is not enough: only Differin short on pm-adapalene of this full. */
   const donors=products.filter(p=>p!==keeper
    &&keyFor(p.name)===nameKey
    &&(p.stepIds||[]).includes('pm-adapalene')
    &&/дифферин/i.test(p.name||'')
    &&isConcentrationShortOf(p.name,keeper.name));
   for(const donor of donors){
    mergeProductRecords(keeper,donor);
    products.splice(products.indexOf(donor),1);
    changed=true;
   }
  }
 }
 return changed;
}
function mergeDifferinDuplicate(products,keeperId,donorId,cfg){
 if(!Array.isArray(products))return {ok:false,reason:'bad-products'};
 /* Use pair object identity: legacy data may reuse one id for short and renamed full. */
 const pairs=differinDuplicatePairs(products);
 const pair=pairs.find(p=>(p.keeper.id===keeperId&&p.donor.id===donorId)||(p.keeper.id===donorId&&p.donor.id===keeperId));
 if(!pair)return {ok:false,reason:'not-differin-pair'};
 const keep=pair.keeper,drop=pair.donor;
 if(!products.includes(keep)||!products.includes(drop)||keep===drop)return {ok:false,reason:'missing'};
 const dropName=drop.name,dropId=drop.id;
 mergeProductRecords(keep,drop);
 const next=products.filter(p=>p!==drop);
 products.length=0;products.push(...next);
 let cfgChanged=false;
 if(cfg){
  cfgChanged=rewriteStepProductName(cfg,dropName,keep.name)|recordDifferinMerge(cfg,keep.id,dropId,dropName);
 }
 return {ok:true,keeper:keep,donorId:dropId,conflicts:pair.conflicts,cfgChanged:!!cfgChanged};
}
return {VERSION,snapshot,validBackup,splitProducts,productId,migrate,reconcileProducts,mergeData,upgradeBackupData,normalizeBackupData,analytics,scheduled,dateIndex,weekdays,careAvailability,careCompletion,stepDefaults,ensureDefaultTracking,trackedProducts,productStepStates,productDayMark,productTrackingStats,repairDecimalSplitProducts,legacyCommaSplit,stripConcentration,isConcentrationShortOf,rewriteStepProductName,recordDifferinMerge,absorbConfirmedDifferinMerges,differinDuplicatePairs,productFieldConflicts,mergeDifferinDuplicate,VITAMIN_C_ID,ARENCIA};
});
