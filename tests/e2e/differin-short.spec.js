const {test,expect}=require('@playwright/test');

async function bag(page){
  await page.getByRole('navigation',{name:'Разделы'}).getByRole('button',{name:'Косметичка'}).click();
}

test('reconcile Differin short+full stay until confirmed merge; cancel leaves both',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>{
    if(sessionStorage.getItem('seeded-differin-manual'))return;
    sessionStorage.setItem('seeded-differin-manual','1');
    localStorage.setItem('skin:schemaVersion','6');
    localStorage.setItem('skin:cfg',JSON.stringify({steps:{'pm-adapalene':{prod:'Дифферин крем'}}}));
    localStorage.setItem('skin:products',JSON.stringify([
      {id:'pdjollg',name:'Дифферин крем 0,1%',brand:'Дифферин',category:'Адапален',opened:'',pao:0,remaining:'',status:'using',shop:'',stepIds:['pm-adapalene'],trackCalendar:true}
    ]));
    localStorage.setItem('skin:2026-12-09',JSON.stringify({'pm-adapalene':true}));
  });
  await page.goto('/');
  await page.evaluate(()=>{
    SkinCore.reconcileProducts(localStorage,[
      {id:'pm-adapalene',name:'Адапален на всё лицо',prod:'Дифферин крем 0,1%',g:'pm'}
    ]);
  });
  const afterLoad=await page.evaluate(()=>{
    const products=JSON.parse(localStorage.getItem('skin:products')||'[]').filter(p=>/дифферин/i.test(p.name));
    return {names:products.map(p=>p.name).sort(),ids:products.map(p=>p.id).sort(),pairs:SkinCore.differinDuplicatePairs(products).length,short:products.find(p=>p.name==='Дифферин крем')};
  });
  expect(afterLoad.names).toEqual(['Дифферин крем','Дифферин крем 0,1%']);
  expect(afterLoad.pairs).toBe(1);
  expect(afterLoad.short).toMatchObject({brand:'Дифферин',pao:0,opened:''});

  await bag(page);
  await expect(page.locator('#differin-dupes')).toBeVisible();
  await expect(page.locator('#differin-dupes')).toContainText('Останется «Дифферин крем 0,1%»');
  page.once('dialog',d=>d.dismiss());
  await page.locator('#differin-dupes [data-differin-merge]').click();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')).filter(p=>/дифферин/i.test(p.name)).length)).toBe(2);

  const shortId=await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')).find(p=>p.name==='Дифферин крем').id);
  await page.evaluate(async id=>{
    const bytes=new Uint8Array([137,80,78,71,13,10,26,10]);
    await Skin2.photoPut(id,new Blob([bytes],{type:'image/png'}));
  },shortId);

  page.once('dialog',d=>d.accept());
  await page.locator('#differin-dupes [data-differin-merge]').click();
  await expect(page.locator('#differin-dupes')).toBeHidden();
  const merged=await page.evaluate(()=>{
    const cfg=JSON.parse(localStorage.getItem('skin:cfg')||'{}');
    const products=JSON.parse(localStorage.getItem('skin:products')).filter(p=>/дифферин/i.test(p.name));
    return {products:products.map(p=>({id:p.id,name:p.name})),prod:cfg.steps?.['pm-adapalene']?.prod};
  });
  expect(merged.products).toEqual([{id:'pdjollg',name:'Дифферин крем 0,1%'}]);
  expect(merged.prod).toBe('Дифферин крем 0,1%');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:cfg')).differinMerged)).toEqual({[shortId]:'pdjollg'});
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:2026-12-09')))).toEqual({'pm-adapalene':true});
  await expect.poll(()=>page.evaluate(async()=>{
    const keys=await SkinGallery.list('pdjollg');
    return keys.length;
  })).toBeGreaterThan(0);

  await page.evaluate(()=>{
    SkinCore.reconcileProducts(localStorage,[
      {id:'pm-adapalene',name:'Адапален на всё лицо',prod:'Дифферин крем 0,1%',g:'pm'}
    ]);
  });
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')).filter(p=>/дифферин/i.test(p.name)).map(p=>p.name))).toEqual(['Дифферин крем 0,1%']);

  await page.reload();
  await page.evaluate(()=>{
    SkinCore.reconcileProducts(localStorage,[
      {id:'pm-adapalene',name:'Адапален на всё лицо',prod:'Дифферин крем 0,1%',g:'pm'}
    ]);
  });
  const again=await page.evaluate(()=>({
    names:JSON.parse(localStorage.getItem('skin:products')).filter(p=>/дифферин/i.test(p.name)).map(p=>p.name),
    prod:JSON.parse(localStorage.getItem('skin:cfg')||'{}').steps?.['pm-adapalene']?.prod,
    photos:null
  }));
  again.photos=await page.evaluate(async()=>(await SkinGallery.list('pdjollg')).length);
  expect(again.names).toEqual(['Дифферин крем 0,1%']);
  expect(again.prod).toBe('Дифферин крем 0,1%');
  expect(again.photos).toBeGreaterThan(0);
});

test('UI import and reload keep Differin short without confirmation',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>{
    if(sessionStorage.getItem('seeded-differin-import2'))return;
    sessionStorage.setItem('seeded-differin-import2','1');
    localStorage.setItem('skin:schemaVersion','6');
    localStorage.setItem('skin:cfg',JSON.stringify({}));
    localStorage.setItem('skin:products',JSON.stringify([
      {id:'full',name:'Дифферин крем 0,1%',brand:'Дифферин',opened:'',pao:0,status:'using',trackCalendar:true,stepIds:['pm-adapalene']}
    ]));
  });
  await page.goto('/');
  page.on('dialog',d=>d.accept());
  const backup={app:'umyvanie',v:2,data:{
    'skin:schemaVersion':'6',
    'skin:cfg':JSON.stringify({steps:{'pm-adapalene':{prod:'Дифферин крем'}}}),
    'skin:products':JSON.stringify([
      {id:'short',name:'Дифферин крем',brand:'Дифферин',opened:'',pao:0,status:'using',trackCalendar:true,stepIds:['pm-adapalene']},
      {id:'full',name:'Дифферин крем 0,1%',brand:'Дифферин',opened:'',pao:0,status:'using',trackCalendar:true,stepIds:['pm-adapalene']}
    ])
  }};
  await page.evaluate(j=>{window.importDone=window.Skin2.importBackup(j)},backup);
  await expect(page.locator('.import-dialog')).toBeVisible();
  await page.locator('[data-choice=merge]').click();
  await page.evaluate(()=>window.importDone);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')).filter(p=>/дифферин/i.test(p.name)).length)).toBe(2);
  await page.reload();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')).filter(p=>/дифферин/i.test(p.name)).length)).toBe(2);
  await bag(page);
  await expect(page.locator('#differin-dupes [data-differin-merge]')).toBeVisible();
});

test('mock Disk restore+resync does not delete Differin short',async({page})=>{
  let uploads=0;
  const remote={app:'umyvanie',v:2,data:{
    'skin:schemaVersion':'6',
    'skin:cfg':JSON.stringify({steps:{'pm-adapalene':{prod:'Дифферин крем'}}}),
    'skin:products':JSON.stringify([
      {id:'short',name:'Дифферин крем',brand:'Дифферин',opened:'',pao:0,status:'using',trackCalendar:true,stepIds:['pm-adapalene']},
      {id:'full',name:'Дифферин крем 0,1%',brand:'Дифферин',opened:'',pao:0,status:'using',trackCalendar:true,stepIds:['pm-adapalene']}
    ])
  }};
  await page.addInitScript(()=>{
    if(sessionStorage.getItem('seeded-differin-yd2'))return;
    sessionStorage.setItem('seeded-differin-yd2','1');
    localStorage.setItem('yds:umyvanie',JSON.stringify({tok:'fixture-token',dev:'fixture-device'}));
    localStorage.setItem('skin:schemaVersion','6');
    /* Empty cfg so remote short override is kept until manual merge — no silent absorb. */
    localStorage.setItem('skin:cfg',JSON.stringify({}));
    localStorage.setItem('skin:products',JSON.stringify([
      {id:'full',name:'Дифферин крем 0,1%',brand:'Дифферин',opened:'',pao:0,status:'using',trackCalendar:true,stepIds:['pm-adapalene']}
    ]));
  });
  await page.route('https://cloud-api.yandex.net/**',async route=>{
    const u=route.request().url();
    if(u.includes('/download?'))return route.fulfill({json:{href:'https://example.test/backup'}});
    if(u.includes('/upload?')){uploads++;return route.fulfill({json:{href:'https://example.test/upload'}})}
    return route.fulfill({json:{modified:'2026-12-16T12:00:00Z',name:'data.json'}});
  });
  await page.route('https://example.test/backup',route=>route.fulfill({json:remote}));
  await page.route('https://example.test/upload',route=>route.fulfill({status:201,body:''}));
  await page.goto('/');
  await page.getByRole('navigation',{name:'Разделы'}).getByRole('button',{name:'Ещё'}).click();
  await expect(page.locator('.ydsync-box')).toContainText('В Диске есть копия');
  page.on('dialog',d=>d.accept());
  await page.locator('[data-yds=restore]').click();
  await expect(page.locator('.import-dialog')).toBeVisible();
  await page.locator('[data-choice=merge]').click();
  await expect.poll(async()=>page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')||'[]').filter(p=>/дифферин/i.test(p.name)).length)).toBe(2);
  await page.reload();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')).filter(p=>/дифферин/i.test(p.name)).length)).toBe(2);
  await page.getByRole('navigation',{name:'Разделы'}).getByRole('button',{name:'Ещё'}).click();
  await page.locator('[data-yds=now]').click();
  await expect.poll(()=>uploads).toBeGreaterThan(0);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')).filter(p=>/дифферин/i.test(p.name)).length)).toBe(2);
  await bag(page);
  await expect(page.locator('#differin-dupes [data-differin-merge]')).toBeVisible();
});

test('photo overflow aborts Differin merge and keeps both cards',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>{
    if(sessionStorage.getItem('seeded-differin-photos'))return;
    sessionStorage.setItem('seeded-differin-photos','1');
    localStorage.setItem('skin:schemaVersion','6');
    localStorage.setItem('skin:cfg',JSON.stringify({steps:{'pm-adapalene':{prod:'Дифферин крем'}}}));
    localStorage.setItem('skin:products',JSON.stringify([
      {id:'full',name:'Дифферин крем 0,1%',brand:'Дифферин',opened:'',pao:0,status:'using',trackCalendar:true,stepIds:['pm-adapalene']},
      {id:'short',name:'Дифферин крем',brand:'Дифферин',opened:'',pao:0,status:'using',trackCalendar:true,stepIds:['pm-adapalene']}
    ]));
  });
  await page.goto('/');
  await page.evaluate(async()=>{
    const png=()=>new Blob([new Uint8Array([137,80,78,71,13,10,26,10])],{type:'image/png'});
    const max=SkinGallery.MAX;
    const fullItems=[];
    for(let i=0;i<max;i++)fullItems.push({blob:png()});
    await SkinGallery.saveDraft('full',fullItems);
    await SkinGallery.saveDraft('short',[{blob:png()}]);
  });
  await bag(page);
  await expect(page.locator('#differin-dupes [data-differin-merge]')).toBeVisible();
  page.on('dialog',d=>d.accept());
  await page.locator('#differin-dupes [data-differin-merge]').click();
  await expect.poll(async()=>page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')).filter(p=>/дифферин/i.test(p.name)).length)).toBe(2);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:cfg')||'{}').differinMerged||null)).toBe(null);
  expect(await page.evaluate(async()=>(await SkinGallery.list('short')).length)).toBeGreaterThan(0);
  expect(await page.evaluate(async()=>(await SkinGallery.list('full')).length)).toBe(5);
});

test('p10h9vhm legacy duplicate: UI merge, calendar, photos, reload, sync',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const id='p10h9vhm';
  await page.addInitScript(({id})=>{
    if(sessionStorage.getItem('seeded-differin-dup-id'))return;
    sessionStorage.setItem('seeded-differin-dup-id','1');
    localStorage.setItem('skin:schemaVersion','6');
    localStorage.setItem('skin:cfg',JSON.stringify({steps:{'pm-adapalene':{prod:'Дифферин крем'}},reminders:{am:true}}));
    /* Anonymized real shape: short before full, shared fragment id, status conflict. */
    localStorage.setItem('skin:products',JSON.stringify([
      {id,name:'Дифферин крем',brand:'Дифферин',category:'Адапален',opened:'',pao:0,remaining:'',status:'planned',shop:'',stepIds:['pm-adapalene'],trackCalendar:true},
      {id,name:'Дифферин крем 0,1%',brand:'Дифферин',category:'Адапален',opened:'2024-06-01',pao:0,remaining:'',status:'using',shop:'',notes:'meta',stepIds:['pm-adapalene'],trackCalendar:true}
    ]));
    localStorage.setItem('skin:2026-12-09',JSON.stringify({'pm-adapalene':true,_pm:1}));
    localStorage.setItem('yds:umyvanie',JSON.stringify({tok:'fixture-token',dev:'fixture-device'}));
  },{id});
  let uploads=0;
  await page.route('https://cloud-api.yandex.net/**',async route=>{
    const u=route.request().url();
    if(u.includes('/download?'))return route.fulfill({json:{href:'https://example.test/backup'}});
    if(u.includes('/upload?')){uploads++;return route.fulfill({json:{href:'https://example.test/upload'}})}
    return route.fulfill({json:{modified:'2026-12-16T12:00:00Z',name:'data.json'}});
  });
  await page.route('https://example.test/backup',async route=>{
    const snap=await page.evaluate(()=>{
      const data={};
      for(let i=0;i<localStorage.length;i++){
        const k=localStorage.key(i);
        if(k&&k.startsWith('skin:'))data[k]=localStorage.getItem(k);
      }
      return {app:'umyvanie',v:2,data};
    });
    return route.fulfill({json:snap});
  });
  await page.route('https://example.test/upload',route=>route.fulfill({status:201,body:''}));

  await page.goto('/');
  await bag(page);
  await expect(page.locator('#differin-dupes')).toBeVisible();
  await expect(page.locator('#differin-dupes')).toContainText('Останется «Дифферин крем 0,1%»');
  await expect(page.locator('#differin-dupes')).toContainText('status');
  await expect(page.locator('.product-card:has-text("Дифферин")')).toHaveCount(2);

  await page.evaluate(async id=>{
    const bytes=new Uint8Array([137,80,78,71,13,10,26,10]);
    await Skin2.photoPut(id,new Blob([bytes],{type:'image/png'}));
  },id);

  page.once('dialog',d=>d.accept());
  await page.locator('#differin-dupes [data-differin-merge]').click();
  await expect(page.locator('#differin-dupes')).toBeHidden();
  await expect(page.locator('.product-card:has-text("Дифферин крем 0,1%")')).toHaveCount(1);
  await expect(page.locator('.product-card:has-text("Дифферин")')).toHaveCount(1);

  const after=await page.evaluate(()=>{
    const products=JSON.parse(localStorage.getItem('skin:products')).filter(p=>/дифферин/i.test(p.name));
    const cfg=JSON.parse(localStorage.getItem('skin:cfg')||'{}');
    return {
      products,
      day:JSON.parse(localStorage.getItem('skin:2026-12-09')),
      prod:cfg.steps?.['pm-adapalene']?.prod,
      names:cfg.differinMergedNames,
      reminders:cfg.reminders
    };
  });
  expect(after.products).toHaveLength(1);
  expect(after.products[0]).toMatchObject({id,name:'Дифферин крем 0,1%',status:'using',opened:'2024-06-01',notes:'meta'});
  expect(after.prod).toBe('Дифферин крем 0,1%');
  expect(after.names).toEqual({'дифферин крем':id});
  expect(after.day).toEqual({'pm-adapalene':true,_pm:1});
  expect(after.reminders).toEqual({am:true});
  await expect.poll(()=>page.evaluate(async id=>(await SkinGallery.list(id)).length,id)).toBeGreaterThan(0);

  await page.getByRole('navigation',{name:'Разделы'}).getByRole('button',{name:'Календарь',exact:true}).click();
  await page.locator('#cal-tabs [data-m=ad]').click();
  await expect(page.locator('#cal-product-bar').getByRole('button',{name:'Дифферин крем 0,1%'})).toBeVisible();
  await expect(page.locator('#cal-product-bar').getByRole('button',{name:'Дифферин крем',exact:true})).toHaveCount(0);

  await page.reload();
  await bag(page);
  await expect(page.locator('#differin-dupes')).toBeHidden();
  await expect(page.locator('.product-card:has-text("Дифферин")')).toHaveCount(1);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')).filter(p=>/дифферин/i.test(p.name)).map(p=>p.name))).toEqual(['Дифферин крем 0,1%']);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:2026-12-09')))).toEqual({'pm-adapalene':true,_pm:1});
  await expect.poll(()=>page.evaluate(async id=>(await SkinGallery.list(id)).length,id)).toBeGreaterThan(0);

  /* Sync: remote short with canonical id must re-absorb via name marker. */
  const shortId=await page.evaluate(()=>SkinCore.productId('Дифферин крем'));
  const remote={app:'umyvanie',v:2,data:{
    'skin:schemaVersion':'6',
    'skin:cfg':JSON.stringify({steps:{'pm-adapalene':{prod:'Дифферин крем'}}}),
    'skin:products':JSON.stringify([
      {id:shortId,name:'Дифферин крем',brand:'Дифферин',status:'planned',trackCalendar:true,stepIds:['pm-adapalene']},
      {id,name:'Дифферин крем 0,1%',brand:'Дифферин',status:'using',opened:'2024-06-01',notes:'meta',trackCalendar:true,stepIds:['pm-adapalene']}
    ]),
    'skin:2026-12-09':JSON.stringify({'pm-adapalene':true,_pm:1})
  }};
  await page.unroute('https://example.test/backup');
  await page.route('https://example.test/backup',route=>route.fulfill({json:remote}));
  await page.getByRole('navigation',{name:'Разделы'}).getByRole('button',{name:'Ещё'}).click();
  page.on('dialog',d=>d.accept());
  await page.locator('[data-yds=restore]').click();
  await expect(page.locator('.import-dialog')).toBeVisible();
  await page.locator('[data-choice=merge]').click();
  await expect.poll(async()=>page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')||'[]').filter(p=>/дифферин/i.test(p.name)).map(p=>p.name))).toEqual(['Дифферин крем 0,1%']);
  await page.getByRole('navigation',{name:'Разделы'}).getByRole('button',{name:'Ещё'}).click();
  await page.locator('[data-yds=now]').click();
  await expect.poll(()=>uploads).toBeGreaterThan(0);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:2026-12-09')))).toEqual({'pm-adapalene':true,_pm:1});
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:cfg')).reminders)).toEqual({am:true});
});
