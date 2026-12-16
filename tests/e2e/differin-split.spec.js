const {test,expect}=require('@playwright/test');

test('decimal comma Differin fragments repair on load and stay single after reload',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.clock.setFixedTime(new Date('2026-12-15T12:00:00'));
  await page.addInitScript(()=>{
    if(sessionStorage.getItem('seeded-differin-fix'))return;
    sessionStorage.setItem('seeded-differin-fix','1');
    localStorage.setItem('skin:schemaVersion','4');
    localStorage.setItem('skin:cfg',JSON.stringify({}));
    localStorage.setItem('skin:products',JSON.stringify([
      {id:'p-full',name:'Дифферин крем 0,1%',status:'using',trackCalendar:true,stepIds:['pm-adapalene']},
      {id:'p-frag0',name:'Дифферин крем 0',status:'using',trackCalendar:true,stepIds:['pm-adapalene']},
      {id:'p-frag1',name:'1%',status:'using',trackCalendar:true,stepIds:['pm-adapalene']}
    ]));
    localStorage.setItem('skin:2026-12-09',JSON.stringify({'pm-adapalene':true}));
  });
  await page.goto('/');
  const after=await page.evaluate(()=>{
    const products=JSON.parse(localStorage.getItem('skin:products'));
    return {
      schema:localStorage.getItem('skin:schemaVersion'),
      names:products.map(p=>p.name),
      tracked:products.filter(p=>p.trackCalendar).map(p=>p.name),
      hist:JSON.parse(localStorage.getItem('skin:2026-12-09'))
    };
  });
  expect(after.schema).toBe(String(require('../../core.js').VERSION));
  expect(after.names.filter(n=>/дифферин|1%/i.test(n))).toEqual(['Дифферин крем 0,1%']);
  expect(after.tracked).toEqual(['Дифферин крем 0,1%']);
  expect(after.hist).toEqual({'pm-adapalene':true});

  await page.getByRole('navigation',{name:'Разделы'}).getByRole('button',{name:'Календарь',exact:true}).click();
  await page.locator('#cal-tabs [data-m=ad]').click();
  await expect(page.locator('#cal-product-bar').getByRole('button',{name:'Дифферин крем 0,1%'})).toBeVisible();
  await expect(page.locator('#cal-product-bar').getByRole('button',{name:'Дифферин крем 0',exact:true})).toHaveCount(0);
  await expect(page.locator('#cal-product-bar').getByRole('button',{name:'1%',exact:true})).toHaveCount(0);

  await page.reload();
  const again=await page.evaluate(()=>JSON.parse(localStorage.getItem('skin:products')).map(p=>p.name).filter(n=>/дифферин|1%/i.test(n)));
  expect(again).toEqual(['Дифферин крем 0,1%']);
});
