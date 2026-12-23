const {test,expect}=require('@playwright/test');

for(const width of [320,390]){
  test(`ручная синхронизация в шапке: успех, ошибка, повтор и сохранение отметок (${width}px)`,async({page})=>{
    await page.setViewportSize({width,height:740});
    await page.addInitScript(()=>localStorage.setItem('yds:umyvanie',JSON.stringify({tok:'fixture',mod:'base',dev:'fixture'})));
    let calls=0,uploaded,fail=false,release;
    await page.route(url=>!['127.0.0.1','localhost'].includes(url.hostname),route=>route.abort());
    await page.route('https://cloud-api.yandex.net/**',async route=>{
      const url=new URL(route.request().url());
      if(url.pathname.endsWith('/upload'))return route.fulfill({json:{href:'https://mock.test/upload'}});
      if(url.searchParams.get('path')!=='app:/data.json')return route.fulfill({json:{_embedded:{items:[]}}});
      calls++;
      if(fail){await new Promise(resolve=>{release=resolve});return route.fulfill({status:503,json:{}})}
      return route.fulfill({json:{modified:'base'}});
    });
    await page.route('https://mock.test/upload',route=>{uploaded=JSON.parse(route.request().postData());return route.fulfill({status:201,body:''})});
    await page.goto('/');
    const badge=page.locator('.ydsync-badge');
    await expect(badge).toHaveAttribute('data-sync-state','ok');
    await expect(badge.locator('.ydsync-status')).toHaveText(/^✓ \d\d:\d\d$/);
    const box=await badge.boundingBox(),heading=await page.locator('header h1').boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(heading.x+heading.width);
    expect(box.x+box.width).toBeLessThanOrEqual(width);
    expect(await badge.evaluate(el=>el.scrollWidth)).toBeLessThanOrEqual(Math.ceil(box.width));
    fail=true;
    const before=calls;
    await badge.click();
    try{
      await expect.poll(()=>!!release).toBe(true);
      await expect(badge).toBeDisabled();
      await expect(badge).toHaveAttribute('aria-busy','true');
      await expect(badge).toContainText('Обновляю…');
      expect(await badge.boundingBox()).toEqual(box);
      expect(calls).toBe(before+1);
    }finally{fail=false;release?.()}
    await expect(badge).toHaveAccessibleName('Повторить синхронизацию с Яндекс Диском');
    await expect(badge).toBeEnabled();
    expect(await badge.boundingBox()).toEqual(box);
    await badge.click();
    await expect(badge).toHaveAttribute('data-sync-state','ok');
    expect(calls).toBe(before+2);
    // A real care edit is uploaded using manual sync; no local check marks are lost.
    await page.locator('#care-tabs [data-period=am]').click();
    await page.locator('#am-wash').check();
    await badge.click();
    await expect(badge).toHaveAttribute('data-sync-state','ok');
    await expect(page.locator('#am-wash')).toBeChecked();
    expect(Object.entries(uploaded.data).some(([k,v])=>/^skin:\d{4}-\d\d-\d\d$/.test(k)&&JSON.parse(v)['am-wash'])).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test('первая облачная копия: кнопка ведёт к безопасному восстановлению, а не перезаписывает её',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('yds:umyvanie',JSON.stringify({tok:'fixture',dev:'fixture'})));
  let uploads=0,release;
  await page.route('https://cloud-api.yandex.net/**',async route=>{
    if(route.request().url().includes('/upload?'))uploads++;
    if(!release)await new Promise(resolve=>{release=resolve});
    return route.fulfill({json:{modified:'remote'}});
  });
  await page.goto('/');
  const badge=page.locator('.ydsync-badge');
  const nav=page.getByRole('navigation',{name:'Разделы'});
  try{
    await expect.poll(()=>!!release).toBe(true);
    await nav.getByRole('button',{name:'Ещё'}).click();
    await expect(page.locator('[data-yds=restore]')).toBeDisabled();
    await expect(page.locator('[data-yds=now]')).toBeDisabled();
    await nav.getByRole('button',{name:'Сегодня'}).click();
  }finally{release?.()}
  await expect(badge).toHaveAttribute('data-sync-state','restore');
  await badge.click();
  await expect(page.locator('.ydsync-box')).toBeVisible();
  await expect(page.locator('.ydsync-box')).toContainText('В Диске есть копия');
  await expect(page.locator('[data-yds=restore]')).toBeVisible();
  await expect(page.locator('[data-yds=restore]')).toBeEnabled();
  expect(uploads).toBe(0);
});

test('без привязки Яндекс Диска кнопка скрыта',async({page})=>{
  await page.goto('/');
  await expect(page.locator('.ydsync-badge')).toBeHidden();
});
