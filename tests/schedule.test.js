const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../core.js');

test('daily is the default, and weekdays use calendar dates',()=>{
  assert.equal(C.scheduled(undefined,'2026-11-29'),true);
  assert.equal(C.scheduled({mode:'daily'},'2026-11-30'),true);
  const weekly={mode:'weekdays',days:[0,4]};
  assert.deepEqual(['2026-11-29','2026-11-30','2026-12-03','2026-12-06']
    .map(date=>C.scheduled(weekly,date)),[true,false,true,true]);
});

test('alternating dates stay anchored across leap days, months and years',()=>{
  const alternating={mode:'alternate',start:'2028-02-28'};
  assert.deepEqual(['2028-02-26','2028-02-27','2028-02-28','2028-02-29','2028-03-01','2028-03-02','2028-03-03']
    .map(date=>C.scheduled(alternating,date)),[false,false,true,false,true,false,true]);
  assert.equal(C.scheduled({mode:'alternate',start:'2026-12-31'},'2027-01-02'),true);
  assert.equal(C.scheduled({mode:'alternate',start:'2026-02-30'},'2026-03-02'),false);
});

test('periodicity combines with disabled steps and treatment-specific rules',()=>{
  const day='2027-02-01'; // Monday
  const step={schedule:{mode:'weekdays',days:[1]}};
  const context={rest:true,lashMaintenance:true};
  assert.equal(C.careAvailability({...step,hidden:true},day,context),'hidden');
  assert.equal(C.careAvailability({...step,lash:'am'},day,context),'hidden');
  assert.equal(C.careAvailability({...step,lash:'pm'},day,context),'due');
  assert.equal(C.careAvailability({...step,lash:'pm'},'2027-02-03',context),'hidden');
  assert.equal(C.careAvailability({...step,adOnly:true},day,context),'hidden');
  assert.equal(C.careAvailability({...step,id:'pm-adapalene'},day,context),'rest');
  assert.equal(C.careAvailability({...step,id:'pm-adapalene'},'2027-02-02',context),'hidden');
});

test('analytics exclude periods with no required steps and retain legacy counts',()=>{
  const data={
    'skin:2026-11-28':JSON.stringify({'am-wash':true,_am:1,_pm:0}),
    'skin:2026-11-29':JSON.stringify({'am-wash':true,_am:1,_pm:null}),
    'skin:2026-11-30':JSON.stringify({'am-wash':true,_am:null,_pm:null})
  };
  assert.equal(C.analytics({getItem:key=>data[key]},'2026-11-30',3).completion,67);
});

test('backup merge brings in schedules for other steps and preserves conflicts and dated plans',()=>{
  const monday={mode:'weekdays',days:[1]},thursday={mode:'weekdays',days:[4]};
  const local={
    'skin:cfg':JSON.stringify({steps:{'am-wash':{schedule:monday}},custom:[{id:'custom',name:'Мой шаг'}]}),
    'skin:plan:2026-11-30':'{"am":[]}'
  };
  const incoming={
    'skin:cfg':JSON.stringify({
      steps:{'am-wash':{schedule:thursday,name:'Очищение'},'pm-wash':{schedule:thursday}},
      custom:[{id:'custom',schedule:monday}]
    }),
    'skin:plan:2026-11-30':'{"am":[{"id":"am-wash"}]}',
    'skin:plan:2026-12-01':'{"pm":[]}'
  };
  const {data,conflicts}=C.mergeData(local,incoming);
  assert.deepEqual(JSON.parse(data['skin:cfg']),{
    steps:{'am-wash':{schedule:monday,name:'Очищение'},'pm-wash':{schedule:thursday}},
    custom:[{id:'custom',name:'Мой шаг',schedule:monday}]
  });
  assert.deepEqual(conflicts,['skin:cfg / steps / am-wash / schedule','skin:plan:2026-11-30']);
  assert.equal(data['skin:plan:2026-11-30'],local['skin:plan:2026-11-30']);
  assert.equal(data['skin:plan:2026-12-01'],incoming['skin:plan:2026-12-01']);
});

test('merging a default and a manually entered Arencia card keeps one card and its metadata',()=>{
  const automatic={id:C.productId(C.ARENCIA),name:C.ARENCIA,status:'planned',stepIds:[C.VITAMIN_C_ID]};
  const manual={id:'manual',name:C.ARENCIA,status:'planned',notes:'Уже в списке',stepIds:['legacy-vit-c']};
  const spare={id:'spare',name:C.ARENCIA,status:'spare',stepIds:[]};
  const {data}=C.mergeData({'skin:products':JSON.stringify([automatic])},{
    'skin:cfg':JSON.stringify({custom:[{id:'legacy-vit-c',personalVitaminC:true}]}),
    'skin:products':JSON.stringify([manual,spare])
  });
  assert.deepEqual(JSON.parse(data['skin:products']),[manual,spare]);
});
