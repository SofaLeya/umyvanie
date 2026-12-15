const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../core.js');

function store(seed={}){
  const data={...seed};
  return {
    get length(){return Object.keys(data).length},
    key(i){return Object.keys(data)[i]||null},
    getItem(k){return data[k]??null},
    setItem(k,v){data[k]=String(v)},
    removeItem(k){delete data[k]},
    data
  };
}

const defaults=[
  {id:'am-wash',name:'Умыться',prod:'SaliZink',g:'am'},
  {id:'am-serum',name:'Сыворотка на щёки',prod:'Cheek Serum',g:'am',schedule:{mode:'weekdays',days:[2,5]}},
  {id:'pm-adapalene',name:'Адапален',prod:'Дифферин крем 0,1%',g:'pm'}
];

test('v4 migration enables adapalene tracking once and keeps history keys',()=>{
  const products=[
    {id:'p-ad',name:'Дифферин крем 0,1%',stepIds:['pm-adapalene'],status:'using'},
    {id:'p-serum',name:'Cheek Serum',stepIds:['am-serum'],status:'using'}
  ];
  const s=store({
    'skin:schemaVersion':'3',
    'skin:products':JSON.stringify(products),
    'skin:cfg':JSON.stringify({}),
    'skin:2026-11-01':JSON.stringify({'pm-adapalene':true})
  });
  const first=C.migrate(s,defaults);
  assert.equal(first.changed,true);
  const after=JSON.parse(s.getItem('skin:products'));
  assert.equal(after.find(p=>p.id==='p-ad').trackCalendar,true);
  assert.equal(after.find(p=>p.id==='p-serum').trackCalendar,undefined);
  assert.deepEqual(JSON.parse(s.getItem('skin:2026-11-01')),{'pm-adapalene':true});
  assert.equal(s.getItem('skin:schemaVersion'),'4');
  assert.equal(C.migrate(s,defaults).changed,false);
  assert.equal(JSON.parse(s.getItem('skin:products')).find(p=>p.id==='p-ad').trackCalendar,true);
});

test('ensureDefaultTracking does not override explicit false',()=>{
  const products=[{id:'p-ad',name:'Дифферин',stepIds:['pm-adapalene'],trackCalendar:false}];
  assert.equal(C.ensureDefaultTracking(products),false);
  assert.equal(products[0].trackCalendar,false);
});

test('product day marks and stats honor schedule without counting today miss',()=>{
  const product={id:'p-serum',name:'Cheek Serum',stepIds:['am-serum'],trackCalendar:true};
  const steps={'am-serum':{id:'am-serum',schedule:{mode:'weekdays',days:[2,5]}}};
  // 2026-12-01 Tue, 12-04 Fri, 12-05 Sat, 12-08 Mon? 
  // Tue=2, Fri=5 in JS getUTCDay mapped by scheduled()
  const s=store({
    'skin:2026-12-01':JSON.stringify({'am-serum':true}), // Tue due done
    'skin:2026-12-04':JSON.stringify({}), // Fri due missed
    'skin:2026-12-05':JSON.stringify({'am-serum':true}) // Sat off-plan
  });
  const tue=C.productDayMark(C.productStepStates(product,JSON.parse(s.getItem('skin:2026-12-01')),steps,'2026-12-01',{}));
  const fri=C.productDayMark(C.productStepStates(product,{},steps,'2026-12-04',{}));
  const sat=C.productDayMark(C.productStepStates(product,JSON.parse(s.getItem('skin:2026-12-05')),steps,'2026-12-05',{}));
  assert.equal(tue,'on');
  assert.equal(fri,'plan');
  assert.equal(sat,'on');
  const stats=C.productTrackingStats(s,product,steps,'2026-12-05',5,()=>({}));
  assert.equal(stats.planned,2);
  assert.equal(stats.done,1);
  assert.equal(stats.missed,1);
  assert.equal(stats.offPlan,1);
  assert.equal(stats.adherence,50);
  const todayPending=C.productTrackingStats(s,product,steps,'2026-12-04',1,()=>({}));
  assert.equal(todayPending.planned,0);
  assert.equal(todayPending.missed,0);
});

test('multi-step same day counts separate due facts',()=>{
  const product={id:'p-cream',name:'Cream',stepIds:['am-cream','pm-cream'],trackCalendar:true};
  const steps={
    'am-cream':{id:'am-cream',schedule:{mode:'daily'}},
    'pm-cream':{id:'pm-cream',schedule:{mode:'daily'}}
  };
  const s=store({'skin:2026-12-01':JSON.stringify({'am-cream':true,'pm-cream':true})});
  const stats=C.productTrackingStats(s,product,steps,'2026-12-02',2,()=>({}));
  assert.equal(stats.planned,2);
  assert.equal(stats.done,2);
  assert.equal(stats.offPlan,0);
});

test('old backup import keeps adapalene days and enables tracking via upgrade',()=>{
  const old={
    app:'umyvanie',v:1,
    data:{
      'skin:schemaVersion':'3',
      'skin:cfg':JSON.stringify({}),
      'skin:products':JSON.stringify([{id:'p-ad',name:'Дифферин крем 0,1%',stepIds:['pm-adapalene'],status:'using'}]),
      'skin:2026-10-10':JSON.stringify({'pm-adapalene':true})
    }
  };
  const incoming=C.validBackup(old);
  const upgraded=C.upgradeBackupData(incoming,defaults);
  assert.equal(upgraded['skin:schemaVersion'],'4');
  assert.equal(JSON.parse(upgraded['skin:products'])[0].trackCalendar,true);
  assert.deepEqual(JSON.parse(upgraded['skin:2026-10-10']),{'pm-adapalene':true});
});
