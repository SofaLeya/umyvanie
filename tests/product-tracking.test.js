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
  assert.equal(s.getItem('skin:schemaVersion'),String(C.VERSION));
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
  assert.equal(upgraded['skin:schemaVersion'],String(C.VERSION));
  assert.equal(JSON.parse(upgraded['skin:products'])[0].trackCalendar,true);
  assert.deepEqual(JSON.parse(upgraded['skin:2026-10-10']),{'pm-adapalene':true});
});


test('splitProducts keeps decimal commas but still splits product lists',()=>{
  assert.deepEqual(C.splitProducts('Дифферин крем 0,1%'),['Дифферин крем 0,1%']);
  assert.deepEqual(C.splitProducts('SaliZink на лоб и нос, Kora на щёки и подбородок'),['SaliZink','Kora']);
  assert.deepEqual(C.legacyCommaSplit('Дифферин крем 0,1%'),['Дифферин крем 0','1%']);
});

test('v5 repairs Differin decimal-split duplicates without losing adapalene history or merging other products',()=>{
  const defaults=[
    {id:'pm-adapalene',name:'Адапален на всё лицо',prod:'Дифферин крем 0,1%',g:'pm'},
    {id:'am-wash',name:'Умыться',prod:'SaliZink на лоб и нос, Kora на щёки',g:'am'}
  ];
  const buggy=[
    {id:'p-full',name:'Дифферин крем 0,1%',status:'using',trackCalendar:true,stepIds:['pm-adapalene']},
    {id:'p-frag0',name:'Дифферин крем 0',status:'using',trackCalendar:true,stepIds:['pm-adapalene']},
    {id:'p-frag1',name:'1%',status:'using',trackCalendar:true,stepIds:['pm-adapalene']},
    {id:'p-sali',name:'SaliZink',status:'using',stepIds:['am-wash']},
    {id:'p-kora',name:'Kora',status:'using',stepIds:['am-wash']}
  ];
  const s=store({
    'skin:schemaVersion':'4',
    'skin:cfg':JSON.stringify({}),
    'skin:products':JSON.stringify(buggy),
    'skin:2026-12-02':JSON.stringify({'pm-adapalene':true}),
    'skin:2026-12-09':JSON.stringify({'pm-adapalene':true})
  });
  assert.equal(C.migrate(s,defaults).changed,true);
  const products=JSON.parse(s.getItem('skin:products'));
  assert.equal(s.getItem('skin:schemaVersion'),String(C.VERSION));
  assert.deepEqual(new Set(products.map(p=>p.name)),new Set(['Дифферин крем 0,1%','Kora','SaliZink']));
  assert.equal(C.trackedProducts(products).length,1);
  assert.equal(C.trackedProducts(products)[0].name,'Дифферин крем 0,1%');
  assert.deepEqual(JSON.parse(s.getItem('skin:2026-12-02')),{'pm-adapalene':true});
  assert.deepEqual(JSON.parse(s.getItem('skin:2026-12-09')),{'pm-adapalene':true});
  assert.equal(C.migrate(s,defaults).changed,false);
  C.reconcileProducts(s,defaults);
  assert.deepEqual(new Set(JSON.parse(s.getItem('skin:products')).map(p=>p.name)),new Set(['Дифферин крем 0,1%','Kora','SaliZink']));
});

test('v5 rebuilds full Differin name from fragments only and backup upgrade repairs too',()=>{
  const defaults=[{id:'pm-adapalene',name:'Адапален',prod:'Дифферин крем 0,1%',g:'pm'}];
  const s=store({
    'skin:schemaVersion':'4',
    'skin:cfg':JSON.stringify({}),
    'skin:products':JSON.stringify([
      {id:'p0',name:'Дифферин крем 0',status:'using',trackCalendar:true,stepIds:['pm-adapalene']},
      {id:'p1',name:'1%',status:'using',trackCalendar:true,stepIds:['pm-adapalene']}
    ]),
    'skin:2026-11-01':JSON.stringify({'pm-adapalene':true})
  });
  C.migrate(s,defaults);
  const products=JSON.parse(s.getItem('skin:products'));
  assert.equal(products.length,1);
  assert.equal(products[0].name,'Дифферин крем 0,1%');
  assert.equal(products[0].trackCalendar,true);
  const upgraded=C.upgradeBackupData({
    'skin:schemaVersion':'4',
    'skin:cfg':JSON.stringify({}),
    'skin:products':JSON.stringify([
      {id:'a',name:'Дифферин крем 0',stepIds:['pm-adapalene'],trackCalendar:true},
      {id:'b',name:'1%',stepIds:['pm-adapalene'],trackCalendar:true}
    ]),
    'skin:2026-11-01':JSON.stringify({'pm-adapalene':true})
  },defaults);
  assert.equal(upgraded['skin:schemaVersion'],String(C.VERSION));
  assert.equal(JSON.parse(upgraded['skin:products']).length,1);
  assert.equal(JSON.parse(upgraded['skin:products'])[0].name,'Дифферин крем 0,1%');
  assert.deepEqual(JSON.parse(upgraded['skin:2026-11-01']),{'pm-adapalene':true});
});


test('merge keeps explicit trackCalendar false and repair needs shared steps for a lone fragment',()=>{
  const keeper={id:'full',name:'Дифферин крем 0,1%',trackCalendar:false,stepIds:['pm-adapalene'],notes:'mine'};
  const donor={id:'frag',name:'Дифферин крем 0',trackCalendar:true,stepIds:['pm-adapalene'],brand:'Differin'};
  C.repairDecimalSplitProducts([keeper,donor],[{id:'pm-adapalene',prod:'Дифферин крем 0,1%'}]);
  // mergeProductRecords via absorb should not flip false→true
  const products=[
    {id:'full',name:'Дифферин крем 0,1%',trackCalendar:false,stepIds:['pm-adapalene'],notes:'mine'},
    {id:'frag',name:'Дифферин крем 0',trackCalendar:true,stepIds:['pm-adapalene'],brand:'Differin'}
  ];
  assert.equal(C.repairDecimalSplitProducts(products,[{id:'pm-adapalene',prod:'Дифферин крем 0,1%'}]),true);
  assert.equal(products.length,1);
  assert.equal(products[0].id,'full');
  assert.equal(products[0].trackCalendar,false);
  assert.equal(products[0].brand,'Differin');
  assert.equal(products[0].notes,'mine');
});

test('manual card without step link is kept even if name looks like a fragment',()=>{
  const products=[
    {id:'full',name:'Дифферин крем 0,1%',trackCalendar:true,stepIds:['pm-adapalene']},
    {id:'manual',name:'Дифферин крем 0',trackCalendar:false,stepIds:[],notes:'своя банка'}
  ];
  assert.equal(C.repairDecimalSplitProducts(products,[{id:'pm-adapalene',prod:'Дифферин крем 0,1%'}]),false);
  assert.equal(products.length,2);
  assert.equal(products.find(p=>p.id==='manual').notes,'своя банка');
});

test('single linked fragment beside full name is repaired on v4→v5',()=>{
  const defaults=[{id:'pm-adapalene',name:'Адапален',prod:'Дифферин крем 0,1%',g:'pm'}];
  const s=store({
    'skin:schemaVersion':'4',
    'skin:cfg':JSON.stringify({}),
    'skin:products':JSON.stringify([
      {id:'full',name:'Дифферин крем 0,1%',status:'using',trackCalendar:true,stepIds:['pm-adapalene'],opened:'2026-01-01'},
      {id:'frag',name:'Дифферин крем 0',status:'using',trackCalendar:true,stepIds:['pm-adapalene']}
    ]),
    'skin:2026-12-09':JSON.stringify({'pm-adapalene':true})
  });
  assert.equal(C.migrate(s,defaults).changed,true);
  const products=JSON.parse(s.getItem('skin:products'));
  assert.equal(products.filter(p=>/дифферин|1%/i.test(p.name)).length,1);
  assert.equal(products.find(p=>p.id==='full').name,'Дифферин крем 0,1%');
  assert.equal(products.find(p=>p.id==='full').opened,'2026-01-01');
  assert.deepEqual(JSON.parse(s.getItem('skin:2026-12-09')),{'pm-adapalene':true});
});

test('schema 5 migrate heals duplicates reintroduced by backup merge',()=>{
  const defaults=[{id:'pm-adapalene',name:'Адапален',prod:'Дифферин крем 0,1%',g:'pm'}];
  const local={
    'skin:schemaVersion':'5',
    'skin:cfg':JSON.stringify({}),
    'skin:products':JSON.stringify([
      {id:'full',name:'Дифферин крем 0,1%',trackCalendar:true,stepIds:['pm-adapalene']}
    ]),
    'skin:2026-12-09':JSON.stringify({'pm-adapalene':true})
  };
  const incoming=C.upgradeBackupData({
    'skin:schemaVersion':'4',
    'skin:cfg':JSON.stringify({}),
    'skin:products':JSON.stringify([
      {id:'frag0',name:'Дифферин крем 0',trackCalendar:true,stepIds:['pm-adapalene']},
      {id:'frag1',name:'1%',trackCalendar:true,stepIds:['pm-adapalene']}
    ]),
    'skin:2026-12-02':JSON.stringify({'pm-adapalene':true})
  },defaults);
  const merged=C.mergeData(local,incoming);
  // Simulate ids from an unrestored fragment copy sneaking into merge payload
  const sneaky={...merged.data,'skin:products':JSON.stringify([
    ...JSON.parse(merged.data['skin:products']),
    {id:'frag0',name:'Дифферин крем 0',trackCalendar:true,stepIds:['pm-adapalene']}
  ])};
  const s=store(sneaky);
  assert.equal(C.migrate(s,defaults).changed,true);
  const names=JSON.parse(s.getItem('skin:products')).map(p=>p.name).filter(n=>/дифферин|1%/i.test(n));
  assert.deepEqual(names,['Дифферин крем 0,1%']);
  assert.equal(JSON.parse(s.getItem('skin:products')).find(p=>p.id==='full').id,'full');
  assert.deepEqual(JSON.parse(s.getItem('skin:2026-12-09')),{'pm-adapalene':true});
  assert.deepEqual(JSON.parse(s.getItem('skin:2026-12-02')),{'pm-adapalene':true});
});


test('repairDecimalSplitProducts never auto-absorbs Differin short↔full',()=>{
  const defaults=[{id:'pm-adapalene',name:'Адапален',prod:'Дифферин крем 0,1%',g:'pm'},{id:'am-wash',name:'Умыться',prod:'SaliZink, Kora',g:'am'}];
  const products=[
    {id:'short',name:'Дифферин крем',status:'using',trackCalendar:true,stepIds:['pm-adapalene'],brand:'Дифферин',opened:'',pao:0},
    {id:'full',name:'Дифферин крем 0,1%',status:'using',trackCalendar:true,stepIds:['pm-adapalene'],opened:'2026-01-01',brand:'Дифферин',pao:0},
    {id:'sali',name:'SaliZink',status:'using',stepIds:['am-wash']}
  ];
  assert.equal(C.isConcentrationShortOf('Дифферин крем','Дифферин крем 0,1%'),true);
  assert.equal(C.repairDecimalSplitProducts(products,defaults),false);
  assert.equal(products.length,3);
  assert.equal(products.find(p=>p.id==='short').name,'Дифферин крем');
});

test('reconcileProducts can create Differin short beside full; pairs detect and manual merge keeps full id',()=>{
  const defaults=[{id:'pm-adapalene',name:'Адапален',prod:'Дифферин крем 0,1%',g:'pm'}];
  const s=store({
    'skin:schemaVersion':'6',
    'skin:cfg':JSON.stringify({steps:{'pm-adapalene':{prod:'Дифферин крем'}}}),
    'skin:products':JSON.stringify([
      {id:'pdjollg',name:'Дифферин крем 0,1%',brand:'Дифферин',category:'Адапален',opened:'',pao:0,remaining:'',status:'using',shop:'',stepIds:['pm-adapalene'],trackCalendar:true}
    ]),
    'skin:2026-12-09':JSON.stringify({'pm-adapalene':true})
  });
  C.reconcileProducts(s,defaults);
  let products=JSON.parse(s.getItem('skin:products')).filter(p=>/дифферин/i.test(p.name));
  assert.equal(products.length,2);
  const pairs=C.differinDuplicatePairs(products);
  assert.equal(pairs.length,1);
  assert.equal(pairs[0].keeper.id,'pdjollg');
  assert.deepEqual(pairs[0].conflicts,[]);
  const result=C.mergeDifferinDuplicate(products,pairs[0].keeper.id,pairs[0].donor.id);
  assert.equal(result.ok,true);
  assert.equal(products.length,1);
  assert.equal(products[0].id,'pdjollg');
  assert.equal(products[0].name,'Дифферин крем 0,1%');
  assert.deepEqual(JSON.parse(s.getItem('skin:2026-12-09')),{'pm-adapalene':true});
});

test('manual merge reports field conflicts and still keeps keeper values when applied',()=>{
  const products=[
    {id:'short',name:'Дифферин крем',status:'using',opened:'2025-06-01',notes:'своя',trackCalendar:true,stepIds:['pm-adapalene']},
    {id:'full',name:'Дифферин крем 0,1%',status:'using',opened:'2026-01-01',trackCalendar:true,stepIds:['pm-adapalene']}
  ];
  const pairs=C.differinDuplicatePairs(products);
  assert.equal(pairs.length,1);
  assert.ok(pairs[0].conflicts.includes('opened'));
  assert.ok(!pairs[0].conflicts.includes('notes'));
  const r=C.mergeDifferinDuplicate(products,'full','short');
  assert.equal(r.ok,true);
  assert.equal(products.length,1);
  assert.equal(products[0].id,'full');
  assert.equal(products[0].opened,'2026-01-01');
  assert.equal(products[0].notes,'своя');
});

test('v5→v6 keeps Differin short+full; migrate/reload do not delete without merge',()=>{
  const defaults=[{id:'pm-adapalene',name:'Адапален',prod:'Дифферин крем 0,1%',g:'pm'}];
  const s=store({
    'skin:schemaVersion':'5',
    'skin:cfg':JSON.stringify({}),
    'skin:products':JSON.stringify([
      {id:'short',name:'Дифферин крем',trackCalendar:true,stepIds:['pm-adapalene']},
      {id:'full',name:'Дифферин крем 0,1%',trackCalendar:true,stepIds:['pm-adapalene'],opened:'2026-01-01'}
    ]),
    'skin:2026-12-01':JSON.stringify({'pm-adapalene':true}),
    'skin:2026-12-09':JSON.stringify({'pm-adapalene':true})
  });
  assert.equal(C.migrate(s,defaults).changed,true);
  assert.equal(s.getItem('skin:schemaVersion'),'6');
  let products=JSON.parse(s.getItem('skin:products')).filter(p=>/дифферин/i.test(p.name));
  assert.equal(products.length,2);
  assert.equal(C.migrate(s,defaults).changed,false);
  C.reconcileProducts(s,defaults);
  products=JSON.parse(s.getItem('skin:products')).filter(p=>/дифферин/i.test(p.name));
  assert.equal(products.length,2);
  assert.deepEqual(JSON.parse(s.getItem('skin:2026-12-09')),{'pm-adapalene':true});
});

test('short Differin without shared step is kept; known fragment variants still repair',()=>{
  const steps=[{id:'pm-adapalene',prod:'Дифферин крем 0,1%'}];
  const manual=[
    {id:'full',name:'Дифферин крем 0,1%',trackCalendar:true,stepIds:['pm-adapalene']},
    {id:'other',name:'Дифферин крем',trackCalendar:false,stepIds:[],notes:'другая банка'}
  ];
  assert.equal(C.repairDecimalSplitProducts(manual,steps),false);
  assert.equal(manual.length,2);
  assert.equal(C.differinDuplicatePairs(manual).length,0);
  const frags=[
    {id:'full',name:'Дифферин крем 0,1%',trackCalendar:true,stepIds:['pm-adapalene']},
    {id:'a',name:'Дифферин крем 0',trackCalendar:true,stepIds:['pm-adapalene']},
    {id:'b',name:'1%',trackCalendar:true,stepIds:['pm-adapalene']}
  ];
  assert.equal(C.repairDecimalSplitProducts(frags,steps),true);
  assert.equal(frags.length,1);
  assert.equal(frags[0].name,'Дифферин крем 0,1%');
});


test('prod short + next concentrated does not absorb using card into planned',()=>{
  const steps=[{id:'s1',prod:'Крем',next:'Крем 0,1%'}];
  const products=[
    {id:'using',name:'Крем',status:'using',opened:'2026-01-01',stepIds:['s1'],trackCalendar:true},
    {id:'planned',name:'Крем 0,1%',status:'planned',stepIds:['s1'],trackCalendar:true}
  ];
  assert.equal(C.repairDecimalSplitProducts(products,steps),false);
  assert.equal(products.length,2);
  assert.equal(products.find(p=>p.id==='using').opened,'2026-01-01');
  assert.equal(products.find(p=>p.id==='using').status,'using');
  assert.equal(products.find(p=>p.id==='planned').opened,undefined);
});

test('short name with two concentrations on one step keeps all cards and short metadata',()=>{
  const steps=[{id:'s1',prod:'Крем 0,1%, Крем 0,3%'}];
  const products=[
    {id:'short',name:'Крем',status:'using',notes:'short-meta',stepIds:['s1'],trackCalendar:true},
    {id:'a',name:'Крем 0,1%',status:'using',stepIds:['s1'],trackCalendar:true},
    {id:'b',name:'Крем 0,3%',status:'using',stepIds:['s1'],trackCalendar:true}
  ];
  assert.equal(C.repairDecimalSplitProducts(products,steps),false);
  assert.equal(products.length,3);
  assert.equal(products.find(p=>p.id==='short').notes,'short-meta');
  assert.equal(products.find(p=>p.id==='a').notes,undefined);
});

test('mergeData/import/reload keep Differin short+full and cream pair without auto glue',()=>{
  const defaults=[
    {id:'pm-adapalene',name:'Адапален',prod:'Дифферин крем 0,1%',g:'pm'},
    {id:'pm-face',name:'Крем',prod:'Крем',next:'Крем 0,1%',g:'pm'}
  ];
  const data={
    'skin:schemaVersion':'6',
    'skin:cfg':JSON.stringify({steps:{'pm-face':{prod:'Крем',next:'Крем 0,1%'}}}),
    'skin:products':JSON.stringify([
      {id:'cream',name:'Крем',status:'using',opened:'2026-02-02',stepIds:['pm-face'],trackCalendar:true},
      {id:'creamFull',name:'Крем 0,1%',status:'using',stepIds:['pm-face'],trackCalendar:true},
      {id:'short',name:'Дифферин крем',brand:'Дифферин',opened:'',pao:0,trackCalendar:true,stepIds:['pm-adapalene']},
      {id:'diff',name:'Дифферин крем 0,1%',brand:'Дифферин',pao:0,trackCalendar:true,stepIds:['pm-adapalene'],opened:'2026-01-01'}
    ]),
    'skin:2026-12-09':JSON.stringify({'pm-adapalene':true})
  };
  const merged=C.mergeData(data,data,defaults);
  let products=JSON.parse(merged.data['skin:products']);
  assert.equal(products.filter(p=>/дифферин/i.test(p.name)).length,2);
  assert.equal(products.find(p=>p.id==='cream').opened,'2026-02-02');
  const s=store(merged.data);
  C.reconcileProducts(s,defaults);
  assert.equal(C.migrate(s,defaults).changed,false);
  products=JSON.parse(s.getItem('skin:products'));
  assert.equal(products.filter(p=>/дифферин/i.test(p.name)).length,2);
  assert.equal(products.find(p=>p.id==='cream').name,'Крем');
  assert.deepEqual(JSON.parse(s.getItem('skin:2026-12-09')),{'pm-adapalene':true});
});

test('full name in cfg without merge marker keeps both Differin cards',()=>{
  const defaults=[{id:'pm-adapalene',name:'Адапален',prod:'Дифферин крем 0,1%',g:'pm'}];
  const local={
    'skin:schemaVersion':'6',
    'skin:cfg':JSON.stringify({steps:{'pm-adapalene':{prod:'Дифферин крем 0,1%'}}}),
    'skin:products':JSON.stringify([
      {id:'full',name:'Дифферин крем 0,1%',status:'using',brand:'Дифферин',opened:'',pao:0,trackCalendar:true,stepIds:['pm-adapalene']}
    ])
  };
  const incoming={
    'skin:schemaVersion':'6',
    'skin:cfg':JSON.stringify({steps:{'pm-adapalene':{prod:'Дифферин крем'}}}),
    'skin:products':JSON.stringify([
      {id:'short',name:'Дифферин крем',status:'using',brand:'Дифферин',opened:'2025-06-01',notes:'с диска',trackCalendar:true,stepIds:['pm-adapalene']},
      {id:'full',name:'Дифферин крем 0,1%',status:'using',brand:'Дифферин',opened:'',pao:0,trackCalendar:true,stepIds:['pm-adapalene']}
    ]),
    'skin:2026-11-01':JSON.stringify({'pm-adapalene':true})
  };
  const merged=C.mergeData(local,incoming,defaults);
  assert.ok(merged.conflicts.some(c=>String(c).includes('skin:cfg')));
  const products=JSON.parse(merged.data['skin:products']).filter(p=>/дифферин/i.test(p.name));
  assert.equal(products.length,2);
  assert.equal(products.find(p=>p.id==='short').opened,'2025-06-01');
  const s=store(merged.data);
  C.reconcileProducts(s,defaults);
  assert.equal(JSON.parse(s.getItem('skin:products')).filter(p=>/дифферин/i.test(p.name)).length,2);
});

test('confirmed Differin merge writes marker; reconcile/cloud restore only with marker',()=>{
  const defaults=[{id:'pm-adapalene',name:'Адапален',prod:'Дифферин крем 0,1%',g:'pm'}];
  const s=store({
    'skin:schemaVersion':'6',
    'skin:cfg':JSON.stringify({steps:{'pm-adapalene':{prod:'Дифферин крем'}}}),
    'skin:products':JSON.stringify([
      {id:'full',name:'Дифферин крем 0,1%',brand:'Дифферин',opened:'',pao:0,status:'using',stepIds:['pm-adapalene'],trackCalendar:true},
      {id:'short',name:'Дифферин крем',brand:'Дифферин',opened:'2025-01-01',notes:'meta',status:'using',stepIds:['pm-adapalene'],trackCalendar:true}
    ]),
    'skin:2026-12-09':JSON.stringify({'pm-adapalene':true})
  });
  const products=JSON.parse(s.getItem('skin:products'));
  const cfg=JSON.parse(s.getItem('skin:cfg'));
  const pair=C.differinDuplicatePairs(products)[0];
  const result=C.mergeDifferinDuplicate(products,pair.keeper.id,pair.donor.id,cfg);
  assert.equal(result.ok,true);
  assert.equal(result.cfgChanged,true);
  assert.equal(cfg.steps['pm-adapalene'].prod,'Дифферин крем 0,1%');
  assert.deepEqual(cfg.differinMerged,{short:'full'});
  assert.deepEqual(cfg.differinMergedNames,{'дифферин крем':'full'});
  assert.equal(products.length,1);
  assert.equal(products[0].opened,'2025-01-01');
  assert.equal(products[0].notes,'meta');
  s.setItem('skin:products',JSON.stringify(products));
  s.setItem('skin:cfg',JSON.stringify(cfg));
  C.reconcileProducts(s,defaults);
  assert.deepEqual(JSON.parse(s.getItem('skin:products')).map(p=>p.name),['Дифферин крем 0,1%']);
  const oldCloud={
    'skin:schemaVersion':'6',
    'skin:cfg':JSON.stringify({steps:{'pm-adapalene':{prod:'Дифферин крем'}}}),
    'skin:products':JSON.stringify([
      {id:'short',name:'Дифферин крем',brand:'Дифферин',opened:'2025-01-01',notes:'meta',status:'using',stepIds:['pm-adapalene'],trackCalendar:true},
      {id:'full',name:'Дифферин крем 0,1%',brand:'Дифферин',opened:'',pao:0,status:'using',stepIds:['pm-adapalene'],trackCalendar:true}
    ])
  };
  const merged=C.mergeData(C.snapshot(s),oldCloud,defaults);
  const after=JSON.parse(merged.data['skin:products']).filter(p=>/дифферин/i.test(p.name));
  assert.equal(after.length,1);
  assert.equal(after[0].id,'full');
  assert.equal(after[0].opened,'2025-01-01');
  assert.equal(after[0].notes,'meta');
  assert.equal(JSON.parse(merged.data['skin:cfg']).differinMerged.short,'full');
});

test('merge marker required: full cfg alone does not absorb; marker does',()=>{
  const products=[
    {id:'full',name:'Дифферин крем 0,1%',stepIds:['pm-adapalene'],trackCalendar:true},
    {id:'short',name:'Дифферин крем',opened:'2025-01-01',stepIds:['pm-adapalene'],trackCalendar:true}
  ];
  assert.equal(C.absorbConfirmedDifferinMerges(products,{steps:{'pm-adapalene':{prod:'Дифферин крем 0,1%'}}}),false);
  assert.equal(products.length,2);
  assert.equal(C.absorbConfirmedDifferinMerges(products,{differinMerged:{short:'full'},steps:{'pm-adapalene':{prod:'Дифферин крем 0,1%'}}}),true);
  assert.equal(products.length,1);
  assert.equal(products[0].id,'full');
  assert.equal(products[0].opened,'2025-01-01');
});

test('without merge marker Differin short is kept for manual merge',()=>{
  const defaults=[{id:'pm-adapalene',name:'Адапален',prod:'Дифферин крем 0,1%',g:'pm'}];
  const products=[
    {id:'short',name:'Дифферин крем',brand:'Дифферин',opened:'',pao:0,trackCalendar:true,stepIds:['pm-adapalene']},
    {id:'full',name:'Дифферин крем 0,1%',brand:'Дифферин',opened:'',pao:0,trackCalendar:true,stepIds:['pm-adapalene']}
  ];
  assert.equal(C.absorbConfirmedDifferinMerges(products,{}),false);
  assert.equal(products.length,2);
  assert.equal(C.differinDuplicatePairs(products).length,1);
  const s=store({'skin:schemaVersion':'6','skin:cfg':'{}','skin:products':JSON.stringify(products)});
  C.reconcileProducts(s,defaults);
  assert.equal(JSON.parse(s.getItem('skin:products')).filter(p=>/дифферин/i.test(p.name)).length,2);
});

test('legacy duplicate id p10h9vhm + status conflict merges; name marker absorbs on sync',()=>{
  const id=C.productId('Дифферин крем 0');
  assert.equal(id,'p10h9vhm');
  assert.notEqual(C.productId('Дифферин крем 0,1%'),id);
  const products=[
    {id,name:'Дифферин крем 0,1%',status:'using',brand:'Дифферин',opened:'2024-06-01',notes:'meta',trackCalendar:true,stepIds:['pm-adapalene']},
    {id,name:'Дифферин крем',status:'planned',brand:'Дифферин',trackCalendar:true,stepIds:['pm-adapalene']}
  ];
  /* find-by-id alone collapses both cards — the post-release missing bug. */
  assert.equal(products.find(p=>p.id===id),products.find(p=>p.id===id));
  const pairs=C.differinDuplicatePairs(products);
  assert.equal(pairs.length,1);
  assert.equal(pairs[0].keeper.name,'Дифферин крем 0,1%');
  assert.equal(pairs[0].donor.name,'Дифферин крем');
  assert.equal(pairs[0].keeper.id,id);
  assert.equal(pairs[0].donor.id,id);
  assert.notEqual(pairs[0].keeper,pairs[0].donor);
  assert.ok(pairs[0].conflicts.includes('status'));
  const cfg={steps:{'pm-adapalene':{prod:'Дифферин крем'}},reminders:{am:true}};
  const next=JSON.parse(JSON.stringify(products));
  const cfgNext=JSON.parse(JSON.stringify(cfg));
  const day={'pm-adapalene':true,_pm:1};
  const result=C.mergeDifferinDuplicate(next,id,id,cfgNext);
  assert.equal(result.ok,true);
  assert.equal(result.reason,undefined);
  assert.equal(next.length,1);
  assert.equal(next[0].id,id);
  assert.equal(next[0].name,'Дифферин крем 0,1%');
  assert.equal(next[0].status,'using');
  assert.equal(next[0].opened,'2024-06-01');
  assert.equal(next[0].notes,'meta');
  assert.equal(next[0].trackCalendar,true);
  assert.equal(cfgNext.steps['pm-adapalene'].prod,'Дифферин крем 0,1%');
  assert.equal(cfgNext.differinMerged,undefined);
  assert.deepEqual(cfgNext.differinMergedNames,{'дифферин крем':id});
  assert.deepEqual(cfgNext.reminders,{am:true});
  assert.deepEqual(day,{'pm-adapalene':true,_pm:1});
  const shortId=C.productId('Дифферин крем');
  const reintroduced=[
    next[0],
    {id:shortId,name:'Дифферин крем',status:'planned',brand:'Дифферин',trackCalendar:true,stepIds:['pm-adapalene']}
  ];
  assert.equal(C.absorbConfirmedDifferinMerges(reintroduced,cfgNext),true);
  assert.equal(reintroduced.length,1);
  assert.equal(reintroduced[0].name,'Дифферин крем 0,1%');
  assert.equal(reintroduced[0].notes,'meta');
  const defaults=[{id:'pm-adapalene',name:'Адапален',prod:'Дифферин крем 0,1%',g:'pm'}];
  const s=store({
    'skin:schemaVersion':'6',
    'skin:cfg':JSON.stringify(cfgNext),
    'skin:products':JSON.stringify([
      {id,name:'Дифферин крем 0,1%',status:'using',brand:'Дифферин',opened:'2024-06-01',notes:'meta',trackCalendar:true,stepIds:['pm-adapalene']},
      {id:shortId,name:'Дифферин крем',status:'planned',brand:'Дифферин',trackCalendar:true,stepIds:['pm-adapalene']}
    ]),
    'skin:2026-12-09':JSON.stringify(day)
  });
  C.reconcileProducts(s,defaults);
  assert.deepEqual(JSON.parse(s.getItem('skin:products')).map(p=>p.name),['Дифферин крем 0,1%']);
  assert.deepEqual(JSON.parse(s.getItem('skin:2026-12-09')),day);
  assert.equal(JSON.parse(s.getItem('skin:cfg')).reminders.am,true);
});

test('absorb with duplicate id keeps full regardless of order; skips independent name matches',()=>{
  const id='p10h9vhm';
  const cfg={differinMergedNames:{'дифферин крем':id}};
  for(const order of ['short-first','full-first']){
    const short={id,name:'Дифферин крем',status:'planned',stepIds:['pm-adapalene'],trackCalendar:true};
    const full={id,name:'Дифферин крем 0,1%',status:'using',opened:'2024-06-01',notes:'meta',stepIds:['pm-adapalene'],trackCalendar:true};
    const products=order==='short-first'?[short,full]:[full,short];
    assert.equal(C.absorbConfirmedDifferinMerges(products,cfg),true);
    assert.equal(products.length,1);
    assert.equal(products[0].name,'Дифферин крем 0,1%');
    assert.equal(products[0].status,'using');
    assert.equal(products[0].notes,'meta');
  }
  const keep=[
    {id,name:'Дифферин крем 0,1%',status:'using',notes:'meta',stepIds:['pm-adapalene'],trackCalendar:true},
    {id:'p-manual',name:'Дифферин крем',status:'using',notes:'своя банка',stepIds:[],trackCalendar:false},
    {id:'p-face',name:'Дифферин крем',status:'using',notes:'лицо',stepIds:['pm-face'],trackCalendar:true}
  ];
  assert.equal(C.absorbConfirmedDifferinMerges(keep,cfg),false);
  assert.equal(keep.length,3);
  assert.equal(keep.find(p=>p.id==='p-manual').notes,'своя банка');
  assert.equal(keep.find(p=>p.id==='p-face').notes,'лицо');
});
