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
