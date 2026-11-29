const {test,expect}=require('@playwright/test');
const {readFile}=require('node:fs/promises');

async function tab(page,name){
  await page.getByRole('navigation',{name:'Разделы'}).getByRole('button',{name,exact:true}).click();
}
async function settings(page){
  await tab(page,'Ещё');
  await page.locator('#all-settings-card > .settings-card-trigger').click();
  await page.locator('#steps-card .settings-card-trigger').click();
}
function editor(page,id){return page.locator('.ed-item[data-id="'+id+'"]')}
async function editStep(page,id){
  const step=editor(page,id);
  await step.locator('[data-ed=open]').click();
  return step;
}
function careStep(page,id){return page.locator('ol li[data-id="'+id+'"]')}
async function period(page,name){await page.locator('#care-tabs [data-period='+name+']').click()}
async function date(page,date){
  await page.clock.setFixedTime(new Date(date+'T12:00:00'));
}
async function dayRecord(page,date){
  return page.evaluate(date=>JSON.parse(localStorage.getItem('skin:'+date)),date);
}

test('weekly switches and alternating start date control progress and navigation',async({page})=>{
  await page.setViewportSize({width:320,height:700});
  await date(page,'2026-11-30');
  await page.goto('/');
  const initial=await page.locator('#care-progress').textContent();
  const total=Number(initial.split(' из ')[1]);
  await settings(page);
  const wash=await editStep(page,'am-wash');
  const mode=wash.getByLabel('Периодичность');
  await expect(mode).toHaveValue('daily');
  await mode.selectOption('weekdays');
  await expect(wash.getByRole('group',{name:'Дни недели'}).locator('span'))
    .toHaveText(['Пн','Вт','Ср','Чт','Пт','Сб','Вс']);
  await wash.locator('label').filter({hasText:'Чт'}).click();
  await wash.locator('label').filter({hasText:'Сб'}).click();
  await wash.locator('label').filter({hasText:'Пн'}).click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await tab(page,'Сегодня');
  await expect(careStep(page,'am-wash')).toHaveAttribute('hidden','');
  await expect(page.locator('#care-progress')).toHaveText('0 из '+(total-1));
  await page.locator('#jump-next').click();
  await expect(careStep(page,'am-brow')).toBeFocused();
  await page.locator('#all-am').click();
  const marked=await dayRecord(page,'2026-11-30');
  expect(marked['am-wash']).toBeUndefined();
  expect(marked._am).toBe(1);

  await date(page,'2026-12-03');
  await page.reload();
  await period(page,'am');
  await expect(careStep(page,'am-wash')).toBeVisible();
  await expect(page.locator('#am-wash')).not.toBeChecked();
  await settings(page);
  const washAgain=await editStep(page,'am-wash');
  await washAgain.getByLabel('Периодичность').selectOption('alternate');
  await washAgain.getByLabel('Дата начала').fill('2026-12-04');
  await tab(page,'Сегодня');
  await expect(careStep(page,'am-wash')).toHaveAttribute('hidden','');
  expect(await dayRecord(page,'2026-11-30')).toEqual(marked);

  for(const [day,visible] of [['2026-12-04',true],['2026-12-05',false],['2026-12-06',true]]){
    await date(page,day);
    await page.reload();
    if(visible)await expect(careStep(page,'am-wash')).toBeVisible();
    else await expect(careStep(page,'am-wash')).toHaveAttribute('hidden','');
  }
});

test('the 05:00 care-day rollover updates a running page',async({page})=>{
  await page.clock.install({time:new Date('2026-11-30T04:59:30')});
  await page.addInitScript(()=>{
    localStorage.setItem('skin:cfg',JSON.stringify({steps:{'am-wash':{schedule:{mode:'weekdays',days:[1]}}}}));
  });
  await page.goto('/');
  await period(page,'am');
  await expect(careStep(page,'am-wash')).toHaveAttribute('hidden','');
  await page.clock.fastForward(60_000);
  await expect(careStep(page,'am-wash')).toBeVisible();
});

test('empty periods are skipped in statistics and archived schedules survive changes',async({page})=>{
  await date(page,'2026-11-27');
  await page.addInitScript(()=>{
    if(localStorage.getItem('skin:cfg'))return;
    const hidden=['am-brow','am-eye','am-serum','am-cream','am-spf','pm-makeup','pm-wash','pm-lash',
      'pm-wait1','pm-buffer','pm-wait2','pm-adapalene','pm-dry','pm-neck'];
    const steps=Object.fromEntries(hidden.map(id=>[id,{hidden:true}]));
    steps['am-wash']={schedule:{mode:'weekdays',days:[5,1,4]}};
    localStorage.setItem('skin:cfg',JSON.stringify({steps,calm:true}));
  });
  await page.goto('/');
  await period(page,'am');
  await page.locator('#am-wash').check();
  expect(await dayRecord(page,'2026-11-27')).toEqual({'am-wash':true,_am:1,_pm:null});
  await expect(page.locator('[data-calm-step]')).toHaveCount(1);

  await date(page,'2026-11-30');
  await page.reload();
  await page.locator('#am-wash').check();
  await date(page,'2026-12-01');
  await page.reload();
  await expect(page.locator('#care-progress')).toHaveText('0 из 0');
  await expect(page.locator('[data-calm-step]')).toHaveCount(0);
  await expect(page.locator('#jump-next')).toHaveCount(0);
  await settings(page);
  const wash=await editStep(page,'am-wash');
  await wash.getByLabel('Периодичность').selectOption('daily');
  await wash.getByLabel('видно').uncheck();
  await tab(page,'Сегодня');
  await expect(page.locator('#care-progress')).toHaveText('0 из 0');

  await tab(page,'Календарь');
  await page.locator('#cal-tabs [data-m=care]').click();
  await page.locator('#cal-prev').click();
  await expect(page.locator('#days [title="30 · всё сделано"] .dot')).toHaveClass(/on/);
  await expect(page.locator('#stats')).toContainText('2 дня');
  await tab(page,'Анализ');
  await expect(page.locator('#analysis-stats')).toContainText('100%');
  expect(await dayRecord(page,'2026-11-27')).toEqual({'am-wash':true,_am:1,_pm:null});
});

test('legacy backup migrates planned vitamin C in place and schedules round-trip',async({page})=>{
  await date(page,'2026-11-30');
  await page.goto('/');
  page.on('dialog',dialog=>dialog.accept());
  const custom={id:'legacy-vit-c',g:'pm',name:'Сыворотка с витамином С',next:'Первая сыворотка',hidden:true};
  const cfg={custom:[custom],order:{pm:['pm-wash',custom.id]},steps:{'am-wash':{name:'Моё очищение'}},cheeks:true};
  const history={'legacy-vit-c':true,_pm:1};
  const product={id:'existing-arencia',name:'Arencia Vitamin C Booster Shot',status:'planned',stepIds:[],notes:'В магазине'};
  const backup={app:'umyvanie',v:2,data:{
    'skin:schemaVersion':'2','skin:cfg':JSON.stringify(cfg),'skin:products':JSON.stringify([product]),
    'skin:2026-11-20':JSON.stringify(history)
  }};
  await page.evaluate(backup=>Skin2.importBackup(backup,'replace'),backup);
  await expect(careStep(page,custom.id)).toHaveAttribute('hidden','');
  expect(await page.locator('#ol-am li').evaluateAll(nodes=>nodes.slice(0,2).map(node=>node.dataset.id)))
    .toEqual(['am-wash',custom.id]);
  await expect(careStep(page,'am-vitamin-c')).toHaveCount(0);
  expect(await dayRecord(page,'2026-11-20')).toEqual(history);
  await tab(page,'Косметичка');
  const arencia=page.locator('.product-card').filter({hasText:product.name});
  await expect(arencia).toHaveCount(1);
  await expect(arencia).toContainText('Запланировано');
  await settings(page);
  const step=await editStep(page,custom.id);
  await expect(step.getByLabel('Средство',{exact:true})).toHaveValue(product.name);
  await expect(step.getByLabel('Подсказки (каждая с новой строки)')).toHaveValue(
    'Наноси на сухую кожу. Начни с 2 раз в неделю. Через 2 недели при хорошей переносимости можно увеличить до 3 раз');
  await expect(step.getByLabel('Пн',{exact:true})).toBeChecked();
  await expect(step.getByLabel('Чт',{exact:true})).toBeChecked();
  await step.getByLabel('видно').check();
  await tab(page,'Сегодня');
  await period(page,'am');
  await expect(careStep(page,custom.id)).toBeVisible();
  await tab(page,'Ещё');
  const downloadPromise=page.waitForEvent('download');
  await page.locator('#bk-save').click();
  const downloaded=JSON.parse(await readFile(await (await downloadPromise).path(),'utf8'));
  expect(downloaded.data['skin:plan:2026-11-30']).toBeDefined();
  await page.evaluate(backup=>Skin2.importBackup(backup,'replace'),downloaded);
  await date(page,'2026-12-01');
  await page.reload();
  await expect(careStep(page,custom.id)).toHaveAttribute('hidden','');
  expect(await dayRecord(page,'2026-11-20')).toEqual(history);
  expect(await page.evaluate(()=>Skin2.getProducts())).toEqual([
    expect.objectContaining({id:product.id,notes:product.notes,status:'using',stepIds:[custom.id]})
  ]);
});

test('Yandex sync keeps schedules whole and merges changes to other steps and history',async({page})=>{
  await date(page,'2026-11-30');
  const baseline={steps:{'am-wash':{schedule:{mode:'daily'}}}};
  const local={steps:{'am-wash':{schedule:{mode:'weekdays',days:[1,4]}}}};
  const remoteCfg={steps:{
    'am-wash':{schedule:{mode:'weekdays',days:[6]}},
    'pm-wash':{schedule:{mode:'alternate',start:'2026-12-01'}}
  }};
  let modified='remote-1';
  let remote={app:'umyvanie',v:2,data:{
    'skin:schemaVersion':'3','skin:cfg':JSON.stringify(remoteCfg),
    'skin:2026-11-28':'{"am-wash":true,"_am":1,"_pm":null}',
    'skin:plan:2026-11-28':'{"am":[{"id":"am-wash"}],"pm":[]}'
  }};
  await page.addInitScript(({baseline,local})=>{
    if(localStorage.getItem('yds:umyvanie'))return;
    localStorage.setItem('yds:umyvanie',JSON.stringify({tok:'fixture-token',mod:'base',dev:'fixture-device'}));
    localStorage.setItem('yds-base:umyvanie',JSON.stringify({'skin:cfg':JSON.stringify(baseline)}));
    localStorage.setItem('skin:cfg',JSON.stringify(local));
  },{baseline,local});
  await page.route('https://cloud-api.yandex.net/**',route=>{
    const url=new URL(route.request().url());
    if(url.pathname.endsWith('/download'))return route.fulfill({json:{href:'https://example.test/backup'}});
    if(url.pathname.endsWith('/upload'))return route.fulfill({json:{href:'https://example.test/upload'}});
    if(url.pathname.endsWith('/copy')||url.searchParams.get('path')==='app:/Копии'){
      return route.fulfill({json:{_embedded:{items:[]}}});
    }
    return route.fulfill({json:{modified,name:'data.json'}});
  });
  await page.route('https://example.test/backup',route=>route.fulfill({json:remote}));
  await page.route('https://example.test/upload',route=>{
    remote=JSON.parse(route.request().postData());
    modified='remote-2';
    return route.fulfill({status:201});
  });
  await page.goto('/');
  await expect.poll(()=>modified).toBe('remote-2');
  expect(JSON.parse(remote.data['skin:cfg']).steps).toEqual({
    'am-wash':local.steps['am-wash'],'pm-wash':remoteCfg.steps['pm-wash']
  });
  expect(remote.data['skin:plan:2026-11-28']).toBeDefined();
  expect(await dayRecord(page,'2026-11-28')).toEqual({'am-wash':true,_am:1,_pm:null});
  await period(page,'pm');
  await expect(careStep(page,'pm-wash')).toHaveAttribute('hidden','');
});
