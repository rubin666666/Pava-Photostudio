const {test,expect}=require('@playwright/test');

test.use({serviceWorkers:'block'});

test('3G: zoom keeps the compact photo until detail is decoded and survives failed upgrades',async({page})=>{
  await page.setExtraHTTPHeaders({ECT:'3g'});
  const details=[];
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  await page.route('**/images/viewer/*',async route=>{
    const url=route.request().url();
    details.push(url);
    if(url.includes('IMG_0243'))return route.abort();
    await gate;
    await route.continue();
  });
  const image=page.locator('#gallery-lightbox-image');
  const width=()=>image.evaluate(img=>img.naturalWidth);
  try{
    await page.goto('/?photo=IMG_4103.webp');
    await expect.poll(width).toBe(640);
    expect(details).toEqual([]);
    await page.keyboard.press('+');
    await expect.poll(()=>details.length).toBeGreaterThan(0);
    expect(await width()).toBe(640);
    const enlarged=await image.evaluate(img=>img.style.transform);
    release();
    await expect.poll(width).toBeGreaterThan(1200);
    expect(await image.evaluate(img=>img.style.transform)).toBe(enlarged);
    await expect(page.locator('.viewer-placeholder')).toBeHidden();
    await page.keyboard.press('ArrowRight');
    await expect.poll(width).toBe(640);
    await page.keyboard.press('+');
    await expect.poll(()=>details.some(url=>url.endsWith('IMG_0243.webp'))).toBe(true);
    await page.waitForLoadState('networkidle');
    expect(await width()).toBe(640);
    await expect(page.locator('.viewer-retry')).toBeHidden();
    await expect(page.locator('#gallery-lightbox-preview')).toHaveClass(/zoomed/);
  }finally{release();}
});

test('fast paging skips full frames between the first step and the resting photo',async({page})=>{
  await page.setExtraHTTPHeaders({ECT:'3g'});
  const frames=[];
  page.on('request',request=>{
    if(/\/(photo\/640|images\/viewer)\/IMG_/.test(request.url()))frames.push(request.url());
  });
  await page.goto('/?photo=IMG_4103.webp');
  await page.waitForFunction(()=>document.querySelector('#gallery-lightbox-image')?.naturalWidth);
  frames.length=0;
  await page.locator('.gallery-lightbox-next').evaluate(button=>{
    for(let i=0;i<7;i++)button.click();
  });
  const image=page.locator('#gallery-lightbox-image');
  await expect.poll(()=>image.evaluate(img=>img.naturalWidth?img.currentSrc:'')).toContain('/photo/640/IMG_8423');
  expect(frames.filter(url=>!url.endsWith('IMG_0243.webp')&&!url.endsWith('IMG_8423.webp'))).toEqual([]);
  expect(frames.length).toBeLessThanOrEqual(2);
});

test('favourites sync across language tabs without changing the open photo',async({page,context})=>{
  const other=await context.newPage();
  await Promise.all([page.goto('/#gallery'),other.goto('/en#gallery')]);
  const hearts=page.locator('#studio-gallery .tile-heart:visible');
  const saved=other.locator('#studio-gallery .tile-heart:visible');
  await hearts.first().click();
  await hearts.nth(1).click();
  await expect(other.locator('[data-panel=compare-saved]')).toBeVisible();
  await other.getByRole('button',{name:'♡ Favourites'}).click();
  await expect(saved).toHaveCount(2);
  await other.locator('#studio-gallery .open-frame:visible').first().click();
  await hearts.first().evaluate(button=>button.click());
  await expect(other.locator('.save-photo')).toHaveAttribute('aria-pressed','false');
  await expect(other.locator('#gallery-lightbox-image')).toHaveAttribute('src',/IMG_4103/);
  await other.keyboard.press('Escape');
  await expect(saved).toHaveCount(1);
  await hearts.nth(1).evaluate(button=>button.click());
  await expect(other.locator('#empty-selection')).toBeVisible();
});
