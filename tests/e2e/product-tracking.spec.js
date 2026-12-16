const {test,expect}=require('@playwright/test');

async function tab(page,name){
  await page.getByRole('navigation',{name:'Разделы'}).getByRole('button',{name,exact:true}).click();
}
async function date(page,iso){
  await page.clock.setFixedTime(new Date(iso+'T12:00:00'));
}

test('adapalene history migrates and multi-product calendar tracks schedule',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await date(page,'2026-12-15');
  await page.addInitScript(()=>{
    localStorage.setItem('skin:schemaVersion','3');
    localStorage.setItem('skin:cfg',JSON.stringify({
      steps:{'am-serum':{schedule:{mode:'weekdays',days:[2,5]}}}
    }));
    localStorage.setItem('skin:products',JSON.stringify([
      {id:'p-ad',name:'Дифферин крем 0,1%',brand:'Differin',category:'Адапален',status:'using',stepIds:['pm-adapalene']},
      {id:'p-serum',name:'Cheek Serum',brand:'Test',category:'Сыворотка',status:'using',stepIds:['am-serum']}
    ]));
    localStorage.setItem('skin:2026-12-09',JSON.stringify({'pm-adapalene':true}));
    localStorage.setItem('skin:2026-12-12',JSON.stringify({'am-serum':true}));
  });
  await page.goto('/');
  const products=await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')));
  expect(products.find(p=>p.id==='p-ad').trackCalendar).toBe(true);
  expect(products.find(p=>p.id==='p-serum').trackCalendar).toBeFalsy();
  expect(await page.evaluate(()=>localStorage.getItem('skin:schemaVersion'))).toBe(String(require('../../core.js').VERSION));
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:2026-12-09')))).toEqual({'pm-adapalene':true});

  await tab(page,'Косметичка');
  await page.locator('[data-product=p-serum] [data-action=track]').check();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')).find(p=>p.id==='p-serum').trackCalendar)).toBe(true);

  await tab(page,'Сегодня');
  await page.locator('#care-tabs [data-period=am]').click();
  const serumStep=page.locator('#am-serum');
  await expect(serumStep).toBeVisible();
  await serumStep.check();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:2026-12-15'))['am-serum'])).toBe(true);
  await serumStep.uncheck();
  expect(await page.evaluate(()=>!!JSON.parse(localStorage.getItem('skin:2026-12-15')||'{}')['am-serum'])).toBe(false);

  await tab(page,'Календарь');
  await expect(page.locator('#cal-tabs [data-m=ad]')).toHaveText('Средства');
  await page.locator('#cal-tabs [data-m=ad]').click();
  await expect(page.locator('#cal-product-bar [data-product=all]')).toBeVisible();
  await page.locator('#cal-product-bar [data-product=p-serum]').click();
  await expect(page.locator('#stats')).toContainText('Cheek Serum');

  await page.evaluate(()=>{
    const days=[...document.querySelectorAll('#days .day')];
    const target=days.find(day=>day.querySelector('.day-num,.dot')?.textContent.trim()==='9'||day.textContent.trim()==='9');
    target?.click();
  });
  await expect(page.locator('#dp-products [data-track-product=p-ad]')).toBeChecked();
  await page.locator('#dp-products [data-track-product=p-serum]').check();
  const rec=await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:2026-12-09')));
  expect(rec['pm-adapalene']).toBe(true);
  expect(rec['am-serum']).toBe(true);

  await page.locator('#dp-products [data-track-product=p-ad]').uncheck();
  expect(await page.evaluate(()=>!!JSON.parse(localStorage.getItem('skin:2026-12-09'))['pm-adapalene'])).toBe(false);
  await page.locator('#dp-products [data-track-product=p-ad]').check();

  await tab(page,'Косметичка');
  await page.locator('[data-product=p-serum] [data-action=track]').uncheck();
  await tab(page,'Календарь');
  await expect(page.locator('#cal-product-bar [data-product=p-serum]')).toHaveCount(0);
  await page.locator('#cal-product-bar [data-product=p-ad]').click();
  await expect(page.locator('#stats')).toContainText('Дифферин');

  await tab(page,'Анализ');
  await page.locator('[data-analysis-product=p-ad]').click();
  await expect(page.locator('#analysis-stats')).toContainText('запланировано');
  await expect(page.locator('#analysis-stats')).toContainText('соблюдение');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('rename archive and reload keep stable id history without duplicates',async({page})=>{
  await page.setViewportSize({width:360,height:740});
  await date(page,'2026-12-15');
  await page.addInitScript(()=>{
    if(sessionStorage.getItem('seeded-track'))return;
    sessionStorage.setItem('seeded-track','1');
    localStorage.setItem('skin:schemaVersion','4');
    localStorage.setItem('skin:cfg',JSON.stringify({}));
    localStorage.setItem('skin:products',JSON.stringify([
      {id:'p-ad',name:'Дифферин крем 0,1%',status:'using',trackCalendar:true,stepIds:['pm-adapalene']}
    ]));
    localStorage.setItem('skin:2026-12-10',JSON.stringify({'pm-adapalene':true}));
  });
  await page.goto('/');
  await page.evaluate(()=>{
    const all=JSON.parse(localStorage.getItem('skin:products'));
    const p=all.find(x=>x.id==='p-ad');
    p.name='Differin renamed';
    p.status='archive';
    p.statusBeforeArchive='using';
    localStorage.setItem('skin:products',JSON.stringify(all));
  });
  await page.reload();
  const products=await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')));
  const kept=products.filter(p=>p.id==='p-ad');
  expect(kept).toHaveLength(1);
  expect(kept[0].name).toBe('Differin renamed');
  expect(kept[0].trackCalendar).toBe(true);
  expect(kept[0].status).toBe('archive');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:2026-12-10')))).toEqual({'pm-adapalene':true});
  // history remains addressable by step id after rename
  await tab(page,'Календарь');
  await page.locator('#cal-tabs [data-m=ad]').click();
  await expect(page.locator('#cal-product-bar [data-product=p-ad]')).toBeVisible();
});
