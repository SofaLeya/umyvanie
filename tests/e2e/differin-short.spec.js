const {test,expect}=require('@playwright/test');

test('short Differin крем and full 0,1% collapse to one tracked product',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.clock.setFixedTime(new Date('2026-12-16T12:00:00'));
  await page.addInitScript(()=>{
    if(sessionStorage.getItem('seeded-differin-short'))return;
    sessionStorage.setItem('seeded-differin-short','1');
    localStorage.setItem('skin:schemaVersion','5');
    localStorage.setItem('skin:cfg',JSON.stringify({}));
    localStorage.setItem('skin:products',JSON.stringify([
      {id:'short',name:'Дифферин крем',status:'using',trackCalendar:true,stepIds:['pm-adapalene']},
      {id:'full',name:'Дифферин крем 0,1%',status:'using',trackCalendar:true,stepIds:['pm-adapalene'],opened:'2026-01-01'}
    ]));
    localStorage.setItem('skin:2026-12-09',JSON.stringify({'pm-adapalene':true}));
  });
  await page.goto('/');
  const after=await page.evaluate(()=>{
    const products=JSON.parse(localStorage.getItem('skin:products')||'[]');
    return {
      schema:localStorage.getItem('skin:schemaVersion'),
      differin:products.filter(p=>/дифферин/i.test(p.name)).map(p=>({id:p.id,name:p.name,track:!!p.trackCalendar,opened:p.opened})),
      hist:JSON.parse(localStorage.getItem('skin:2026-12-09'))
    };
  });
  expect(after.schema).toBe('6');
  expect(after.differin).toEqual([{id:'full',name:'Дифферин крем 0,1%',track:true,opened:'2026-01-01'}]);
  expect(after.hist).toEqual({'pm-adapalene':true});

  await page.getByRole('navigation',{name:'Разделы'}).getByRole('button',{name:'Календарь',exact:true}).click();
  await page.locator('#cal-tabs [data-m=ad]').click();
  await expect(page.locator('#cal-product-bar').getByRole('button',{name:'Дифферин крем 0,1%'})).toBeVisible();
  await expect(page.locator('#cal-product-bar').getByRole('button',{name:'Дифферин крем',exact:true})).toHaveCount(0);

  await page.reload();
  const again=await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')).filter(p=>/дифферин/i.test(p.name)).map(p=>p.name));
  expect(again).toEqual(['Дифферин крем 0,1%']);
});

test('UI import merge: Differin ghost collapses, cream short with opened stays',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>{
    if(sessionStorage.getItem('seeded-differin-import'))return;
    sessionStorage.setItem('seeded-differin-import','1');
    localStorage.setItem('skin:schemaVersion','6');
    localStorage.setItem('skin:cfg',JSON.stringify({steps:{'pm-face':{prod:'Крем',next:'Крем 0,1%'}}}));
    localStorage.setItem('skin:products',JSON.stringify([
      {id:'full',name:'Дифферин крем 0,1%',status:'using',trackCalendar:true,stepIds:['pm-adapalene'],opened:'2026-01-01'},
      {id:'cream',name:'Крем',status:'using',opened:'2026-02-02',stepIds:['pm-face'],trackCalendar:true},
      {id:'creamFull',name:'Крем 0,1%',status:'using',stepIds:['pm-face'],trackCalendar:true}
    ]));
  });
  await page.goto('/');
  page.on('dialog',d=>d.accept());
  const backup={
    app:'umyvanie',v:2,data:{
      'skin:schemaVersion':'6',
      'skin:cfg':JSON.stringify({steps:{'pm-face':{prod:'Крем',next:'Крем 0,1%'}}}),
      'skin:products':JSON.stringify([
        {id:'short',name:'Дифферин крем',status:'using',trackCalendar:true,stepIds:['pm-adapalene']},
        {id:'full',name:'Дифферин крем 0,1%',status:'using',trackCalendar:true,stepIds:['pm-adapalene'],opened:'2026-01-01'},
        {id:'cream',name:'Крем',status:'using',opened:'2026-02-02',stepIds:['pm-face'],trackCalendar:true},
        {id:'creamFull',name:'Крем 0,1%',status:'using',stepIds:['pm-face'],trackCalendar:true}
      ])
    }
  };
  await page.evaluate(j=>{window.importDone=window.Skin2.importBackup(j)},backup);
  await expect(page.locator('.import-dialog')).toBeVisible();
  await page.locator('[data-choice=merge]').click();
  await page.evaluate(()=>window.importDone);
  const products=await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')));
  expect(products.filter(p=>/дифферин/i.test(p.name)).map(p=>p.name)).toEqual(['Дифферин крем 0,1%']);
  expect(products.find(p=>p.id==='cream').opened).toBe('2026-02-02');
  expect(products.find(p=>p.id==='creamFull').name).toBe('Крем 0,1%');
  await page.reload();
  const again=await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')).map(p=>({id:p.id,name:p.name,opened:p.opened})));
  expect(again.filter(p=>/дифферин/i.test(p.name)).map(p=>p.name)).toEqual(['Дифферин крем 0,1%']);
  expect(again.find(p=>p.id==='cream').opened).toBe('2026-02-02');
  expect(again.find(p=>p.id==='creamFull').name).toBe('Крем 0,1%');
});

test('mock Yandex Disk restore+resync keeps standalone Differin short on cfg conflict',async({page})=>{
  let uploads=0;
  const remote={
    app:'umyvanie',v:2,data:{
      'skin:schemaVersion':'6',
      'skin:cfg':JSON.stringify({steps:{'pm-adapalene':{prod:'Дифферин крем'}}}),
      'skin:products':JSON.stringify([
        {id:'short',name:'Дифферин крем',status:'using',opened:'2025-06-01',trackCalendar:true,stepIds:['pm-adapalene']},
        {id:'full',name:'Дифферин крем 0,1%',status:'using',opened:'2026-01-01',trackCalendar:true,stepIds:['pm-adapalene']}
      ]),
      'skin:2026-11-01':JSON.stringify({'pm-adapalene':true})
    }
  };
  await page.addInitScript(()=>{
    if(sessionStorage.getItem('seeded-differin-yd'))return;
    sessionStorage.setItem('seeded-differin-yd','1');
    localStorage.setItem('yds:umyvanie',JSON.stringify({tok:'fixture-token',dev:'fixture-device'}));
    localStorage.setItem('skin:schemaVersion','6');
    localStorage.setItem('skin:cfg',JSON.stringify({steps:{'pm-adapalene':{prod:'Дифферин крем 0,1%'}}}));
    localStorage.setItem('skin:products',JSON.stringify([
      {id:'full',name:'Дифферин крем 0,1%',status:'using',opened:'2026-01-01',trackCalendar:true,stepIds:['pm-adapalene']}
    ]));
  });
  await page.route('https://cloud-api.yandex.net/**',async route=>{
    const u=route.request().url();
    if(u.includes('/download?'))return route.fulfill({json:{href:'https://example.test/backup'}});
    if(u.includes('/upload?')){uploads++;return route.fulfill({json:{href:'https://example.test/upload'}})}
    return route.fulfill({json:{modified:'2026-12-16T12:00:00Z',name:'data.json'}});
  });
  await page.route('https://example.test/backup',route=>route.fulfill({json:remote}));
  await page.route('https://example.test/upload',async route=>{
    const body=route.request().postData()||'';
    try{JSON.parse(body)}catch{}
    return route.fulfill({status:201,body:''});
  });
  await page.goto('/');
  await page.getByRole('navigation',{name:'Разделы'}).getByRole('button',{name:'Ещё'}).click();
  await expect(page.locator('.ydsync-box')).toContainText('В Диске есть копия');
  page.on('dialog',d=>d.accept());
  await page.locator('[data-yds=restore]').click();
  await expect(page.locator('.import-dialog')).toBeVisible();
  await page.locator('[data-choice=merge]').click();
  await expect.poll(async()=>{
    const products=await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')||'[]'));
    return products.filter(p=>/дифферин/i.test(p.name)).length;
  }).toBe(2);
  const afterMerge=await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')).map(p=>({id:p.id,name:p.name,opened:p.opened})));
  expect(afterMerge.find(p=>p.id==='short').opened).toBe('2025-06-01');
  expect(afterMerge.find(p=>p.id==='full').name).toBe('Дифферин крем 0,1%');

  await page.reload();
  const afterReload=await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')).map(p=>({id:p.id,name:p.name,opened:p.opened})));
  expect(afterReload.find(p=>p.id==='short').opened).toBe('2025-06-01');
  expect(afterReload.find(p=>p.id==='full').opened).toBe('2026-01-01');

  await page.getByRole('navigation',{name:'Разделы'}).getByRole('button',{name:'Ещё'}).click();
  await page.locator('[data-yds=now]').click();
  await expect.poll(()=>uploads).toBeGreaterThan(0);
  const afterSync=await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')).map(p=>({id:p.id,name:p.name,opened:p.opened})));
  expect(afterSync.find(p=>p.id==='short').opened).toBe('2025-06-01');
  expect(afterSync.find(p=>p.id==='full').name).toBe('Дифферин крем 0,1%');
});
