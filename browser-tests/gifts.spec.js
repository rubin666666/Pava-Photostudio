const {test,expect}=require('@playwright/test');
const {readFile}=require('node:fs/promises');

test('gift stays editable offline, then opens the updated message only on request',async({page,context},info)=>{
  const handoffs=[];
  await context.route('https://t.me/**',route=>{
    handoffs.push(new URL(route.request().url()));
    return route.fulfill({status:200,body:'Test only'});
  });
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(info.project.name==='iphone'?'/':'/en');
  await page.click('#pricing [data-panel=gift]');
  await page.fill('#gift-name','Alex & Sam');
  await page.selectOption('#gift-time',{index:2});
  await page.selectOption('#gift-format','card');
  await context.setOffline(true);
  await page.waitForFunction(()=>!navigator.onLine);
  await page.fill('#gift-wish','Enjoy + smile #1');
  await page.click('#gift-order');
  const draft=page.locator('#gift-text');
  await expect(draft).toBeVisible();
  await expect(draft).toHaveValue(/(Printed card|Друкована листівка)[\s\S]*90[\s\S]*Alex & Sam[\s\S]*Enjoy \+ smile #1/);
  await page.fill('#gift-wish','Enjoy + smile #2');
  await context.setOffline(false);
  await page.waitForFunction(()=>navigator.onLine);
  expect(handoffs).toHaveLength(0);
  expect(context.pages()).toHaveLength(1);
  const message=await draft.inputValue();
  expect(message).toContain('Enjoy + smile #2');
  await page.click('#gift-order');
  await expect.poll(()=>handoffs.length).toBe(1);
  expect(handoffs[0].pathname).toBe('/pavaphoto');
  expect(handoffs[0].searchParams.get('text')).toBe(message);
  expect(errors).toEqual([]);
});

for(const lang of ['uk','en']){
  test('gift certificate preview and sample download: '+lang,async({page},info)=>{
    const en=lang==='en';
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.goto(en?'/en':'/');
    await page.click('#pricing [data-panel=gift]');
    const gift=page.locator('#gift-window');
    const preview=gift.locator('canvas');
    await expect(preview).toBeVisible();
    await page.evaluate(()=>document.fonts.ready);
    const name=en?'Olivia':'Софія';
    const note=en?'May you always see the best in yourself!':'Нехай ці миті залишаться з тобою назавжди!';
    await gift.locator('#gift-name').fill(name);
    await gift.locator('#gift-wish').fill(note);
    await expect(gift.locator('#gift-text')).toHaveValue(en?/Format: Digital certificate/:/Формат: Електронний сертифікат/);
    await gift.locator('#gift-format').selectOption('card');
    const palette=new Set();
    for(const tone of ['burgundy','graphite','cream']){
      await gift.locator('[value='+tone+']').check();
      await expect(gift.locator('.envelope')).toHaveAttribute('data-design',tone);
      palette.add(await preview.evaluate(c=>String(c.getContext('2d').getImageData(0,0,1,1).data)));
      await expect(preview).toHaveAttribute('aria-label',new RegExp(en?'SAMPLE':'ЗРАЗОК'));
      await expect(preview).toHaveAttribute('aria-label',new RegExp(note));
      const message=new URL(await gift.locator('#gift-order').getAttribute('href')).searchParams.get('text');
      expect(message).toContain(note);
      expect(message).toContain(name);
      expect(message).toContain(en?'Format: Printed card':'Формат: Друкована листівка');
      expect(await gift.locator('#gift-text').inputValue()).toBe(message);
    }
    expect(palette.size).toBe(3);
    const ready=page.waitForEvent('download');
    await gift.locator('#gift-download').click();
    const file=await ready;
    expect(file.suggestedFilename()).toContain(en?'sample':'зразок');
    const png=await readFile(await file.path());
    expect([png.readUInt32BE(16),png.readUInt32BE(20)]).toEqual([1600,1040]);
    expect(png.toString('base64')===await preview.evaluate(c=>c.toDataURL().split(',')[1])).toBe(true);
    await gift.evaluate(el=>el.scrollTop=0);
    if(!en)await page.screenshot({path:info.outputPath('gift.png'),scale:'css'});
    await gift.locator('#gift-name').fill('Щ'.repeat(40));
    await gift.locator('#gift-wish').fill('Ж'.repeat(120));
    const longMessage=new URL(await gift.locator('#gift-order').getAttribute('href')).searchParams.get('text');
    expect(longMessage).toContain('Щ'.repeat(40));
    expect(longMessage).toContain('Ж'.repeat(120));
    const longDownload=page.waitForEvent('download');
    await gift.locator('#gift-download').click();
    const longPng=await readFile(await (await longDownload).path());
    expect(longPng.toString('base64')===await preview.evaluate(c=>c.toDataURL().split(',')[1])).toBe(true);
    expect(longPng.equals(png)).toBe(false);
    for(const [width,height] of [[320,568],[568,320],[844,390],[900,640],[1440,900],[3840,2160]]){
      await page.setViewportSize({width,height});
      await expect.poll(()=>gift.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    }
    expect(errors).toEqual([]);
  });
}

test('landscape phone controls',async({page},info)=>{
  test.skip(info.project.name!=='desktop','Fixed CSS sizes');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await page.evaluate(()=>document.fonts.ready);
  for(const [width,height] of [[568,320],[640,360],[667,375],[844,390],[932,430]]){
    await page.setViewportSize({width,height});
    await page.waitForFunction(()=>document.querySelector('.hero-logo').complete);
    await page.screenshot({path:info.outputPath('hero-'+width+'.png')});
    const buttons=await page.locator('.hero-actions').boundingBox();
    const controls=await page.locator('.film-controls').boundingBox();
    expect.soft(buttons.y+buttons.height,width+'px: actions above fold').toBeLessThanOrEqual(height);
    if(controls)expect.soft(buttons.x+buttons.width<=controls.x || buttons.y+buttons.height<=controls.y,width+'px: clear of slider').toBe(true);
  }
  await page.setViewportSize({width:568,height:320});
  await page.click('#pricing [data-panel=gift]');
  await page.locator('[value=burgundy]').check();
  await page.fill('#gift-wish','Нехай кожен кадр збереже твою усмішку!');
  await page.screenshot({path:info.outputPath('gift-wide.png')});
  await page.keyboard.press('Escape');
  await page.locator('.open-frame').first().click();
  await page.waitForFunction(()=>document.querySelector('#gallery-lightbox-image').naturalWidth);
  const count=await page.locator('#gallery-lightbox-count').boundingBox();
  const photo=await page.locator('#gallery-lightbox-image').boundingBox();
  expect(count.x+count.width).toBeLessThan(photo.x);
  await page.screenshot({path:info.outputPath('viewer-wide.png')});
});
