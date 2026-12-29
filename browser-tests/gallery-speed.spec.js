const {test,expect}=require('@playwright/test');
test.use({serviceWorkers:'block'});

// Pin the network baseline: Chrome's estimate can change during parallel tests.
test.beforeEach(async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'connection',{value:{effectiveType:'4g',saveData:false}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
  });
});

for(const slow of [false,true]){
test((slow?'3G: ':'')+'rapid gallery navigation starts immediately and ignores stale responses',async({page})=>{
  if(slow)await page.setExtraHTTPHeaders({ECT:'3g'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  let release;
  const hold=new Promise(resolve=>{release=resolve;});
  await page.route(slow?'**/photo/640/IMG_0243.*':'**/images/viewer/IMG_0243.*',async route=>{
    await hold;
    await route.continue().catch(()=>{});
  });
  await page.goto('/');
  const frames=page.locator('#studio-gallery .open-frame:visible');
  await frames.first().scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelector('#studio-gallery .tile:nth-child(2) img').naturalWidth);
  await frames.first().click();
  const picture=page.locator('#gallery-lightbox-image');
  await expect.poll(()=>picture.evaluate(img=>img.naturalWidth)).toBeGreaterThan(slow?0:1200);
  if(slow)await expect(picture).toHaveAttribute('src',/photo\/640\//);
  const next=page.locator('.gallery-lightbox-next');
  try{
    const immediate=await next.evaluate(button=>{
      button.click();
      return document.querySelector('#gallery-lightbox-image').src;
    });
    expect(immediate).toContain('IMG_0243');
    await expect(page.locator('.viewer-placeholder')).toBeVisible();
    await next.evaluate(button=>{button.click();button.click();button.click();});
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('#gallery-lightbox-count')).toHaveText('4 / 36');
    const id=await frames.nth(3).evaluate(el=>el.parentElement.querySelector('img').src.split('/').pop().split('.')[0]);
    await expect.poll(()=>picture.evaluate(img=>img.naturalWidth>0?img.currentSrc:'')).toContain(id);
    release();
    await page.waitForLoadState('networkidle');
    expect(await picture.evaluate(img=>img.currentSrc)).toContain(id);
    await page.keyboard.press('Escape');
    await expect(page.locator('.gallery-lightbox')).not.toHaveClass(/is-open/);
    expect(errors).toEqual([]);
  }finally{release();}
});
}

test('gallery falls back from AVIF to WebP and lets visitors retry a failed frame',async({page})=>{
  let offline=true;
  await page.route('**/images/viewer/IMG_4103.avif',route=>route.abort());
  await page.route('**/images/viewer/IMG_0243.*',route=>offline?route.abort():route.continue());
  await page.route('**/images/gallery/IMG_0243.webp',route=>offline?route.abort():route.continue());
  await page.goto('/en?photo=IMG_4103.webp');
  const photo=page.locator('#gallery-lightbox-image');
  await expect.poll(()=>photo.evaluate(img=>img.naturalWidth?img.currentSrc:'')).toContain('viewer/IMG_4103.webp');
  await page.keyboard.press('ArrowRight');
  const retry=page.getByRole('button',{name:'Try loading again'});
  await expect(retry).toBeVisible();
  offline=false;
  await retry.click();
  await expect.poll(()=>photo.evaluate(img=>img.naturalWidth?img.currentSrc:'')).toContain('viewer/IMG_0243');
  await expect(retry).toBeHidden();
});

test('3G limits the cover and avoids speculative gallery downloads',async({page})=>{
  await page.setExtraHTTPHeaders({ECT:'3g'});
  const requests=[];
  page.on('request',r=>requests.push(r.url()));
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/light-effects/);
  await page.locator('.open-frame').first().click();
  await page.keyboard.press('ArrowRight');
  const image=page.locator('#gallery-lightbox-image');
  await expect.poll(()=>image.evaluate(i=>i.naturalWidth?i.currentSrc:'')).toContain('/photo/640/IMG_0243');
  expect(requests.filter(url=>/\/images\/viewer\/|\/thumb\/|hero-(?:9679-)?(?:wide|hd)/.test(url))).toEqual([]);
});
