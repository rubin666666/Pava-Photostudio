const {test,expect}=require('@playwright/test');
const AxeBuilder=require('@axe-core/playwright').default;
test.use({reducedMotion:'reduce'});
test('English keeps the studio, gallery, prices and booking flow',async({page})=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/');
  await page.click('.language-switch');
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  await expect(page.locator('.hero-title')).toHaveText('Self-portrait studio in Dnipro');
  await expect(page.locator('#studio-gallery .tile:visible')).toHaveCount(6);
  await page.click('[data-panel=filters]');
  await page.getByRole('button',{name:'Pets',exact:true}).click();
  await page.keyboard.press('Escape');
  await page.click('.price-popular a');
  await expect(page.locator('#booking-package')).toHaveValue('60');
  await expect(page.locator('.times button').first()).toBeVisible();
  await expect(page.locator('#booking-modal')).not.toContainText(/[а-яіїє]/i);
  await page.keyboard.press('Escape');
  await page.goto('/en/ideas/couple');
  await expect(page.locator('h1')).toContainText('Couples');
  await page.click('a[href="/en#gallery"]');
  await expect(page.locator('#studio-gallery .tile:visible')).toHaveCount(1);
  await page.locator('#gallery').evaluate(el=>el.scrollIntoView({behavior:'instant'}));
  await page.click('.language-switch');
  await expect(page).toHaveURL(/\/#gallery$/);
  expect(errors).toEqual([]);
});
test('personal filters persist without overriding shared photos; reset and 404 recovery',async({page})=>{
  await page.goto('/');
  await page.click('[data-panel=filters]');
  await page.getByRole('button',{name:'З тваринами',exact:true}).click();
  await page.reload();
  const tiles=page.locator('#studio-gallery .tile:visible');
  await expect(tiles).toHaveCount(1);
  await page.goto('/#set=IMG_4103.webp,IMG_0243.webp');
  await expect(tiles).toHaveCount(2);
  await page.goto('/not-a-page').then(res=>expect(res.status()).toBe(404));
  await page.click('main a');
  await expect(tiles).toHaveCount(1);
  await page.click('[data-panel=filters]');
  await page.getByRole('button',{name:'Скинути фільтри'}).click();
  await page.reload();
  await expect(tiles).toHaveCount(6);
});
test('background previews, compact filmstrip and large screens',async({page,isMobile})=>{
  await page.goto('/');
  const example=page.locator('.bg-item').first();
  const before=await example.locator('img').getAttribute('src');
  await example.locator('.next-tone').click();
  await expect(example.locator('img')).not.toHaveAttribute('src',before);
  await example.locator('.open-tone').click();
  await expect(page.locator('#studio-gallery .tile:visible:not([data-tone=white])')).toHaveCount(0);
  if(isMobile){
    await page.click('.strip-toggle');
    await expect(page.locator('#studio-gallery')).toHaveClass(/filmstrip/);
    await page.click('.strip-toggle');
    await expect(page.locator('#studio-gallery')).toHaveClass(/journal/);
  }else{
    for(const width of [2560,3840]){
      await page.setViewportSize({width,height:width*9/16});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
  }
});
test('journal hearts and photo mode share the active selection',async({page})=>{
  await page.goto('/');
  const hearts=page.locator('#studio-gallery.journal .tile-heart:visible');
  await expect(hearts).toHaveCount(6);
  await hearts.first().click();
  await expect(page.locator('.gallery-lightbox')).not.toHaveClass(/is-open/);
  await page.reload();
  await page.getByRole('button',{name:'♡ Обране'}).click();
  await expect(hearts).toHaveCount(1);
  const mode=page.getByRole('button',{name:'Фоторежим'});
  await mode.click();
  await expect(page.locator('.gallery-lightbox')).toHaveClass(/clean/);
  await page.keyboard.press('=');
  await expect(page.locator('#gallery-lightbox-image')).toHaveCSS('transform',/matrix\(1.5/);
  await page.click('.gallery-lightbox-close');
  await hearts.first().click();
  await expect(page.locator('#empty-selection')).toBeVisible();
  await expect(mode).toBeDisabled();
});
test('automatic theme follows the device until a manual choice',async({page})=>{
  await page.emulateMedia({colorScheme:'light'});
  await page.goto('/');
  const root=page.locator('html');
  await page.click('.theme-switch');
  await page.click('#theme-options [data-mode=auto]');
  await expect(root).toHaveAttribute('data-theme','light');
  await page.goto('/en/ideas/couple');
  await expect(root).toHaveAttribute('data-theme-mode','auto');
  await page.emulateMedia({colorScheme:'dark'});
  await expect(root).toHaveAttribute('data-theme','dark');
  await page.click('.theme-switch');
  await expect(page.getByRole('button',{name:'Automatic',exact:true})).toHaveAttribute('aria-pressed','true');
  await page.keyboard.press('Escape');
  await expect(page.locator('.theme-switch')).toBeFocused();
  await page.click('.theme-switch');
  await page.click('#theme-options [data-mode=dark]');
  await expect(root).toHaveAttribute('data-theme-mode','dark');
  await page.emulateMedia({colorScheme:'light'});
  await expect(root).toHaveAttribute('data-theme','dark');
});
test('public theme persists between pages and switches back',async({page})=>{
  await page.goto('/');
  await page.click('.theme-switch');
  await page.click('#theme-options [data-mode=light]');
  for (const path of ['/','/ideas','/en']){
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('data-theme','light');
    await expect(page.locator('.theme-switch')).toBeVisible();
    const {violations}=await new AxeBuilder({page}).analyze();
    expect(violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
  }
  await page.click('.theme-switch');
  await page.click('#theme-options [data-mode=dark]');
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
});
test('shared gallery, saved layout and recent frame',async({page})=>{
  await page.goto('/#set=IMG_4103.webp,IMG_0243.webp');
  const tiles=page.locator('#studio-gallery .tile:visible');
  await expect(tiles).toHaveCount(2);
  await page.click('[data-panel=layouts]');
  await page.getByRole('button',{name:'Журнал',exact:true}).click();
  await tiles.last().click();
  await page.reload();
  await expect(page.locator('#studio-gallery')).toHaveClass(/journal/);
  await page.click('[data-panel=filters]');
  await page.getByRole('button',{name:'Останній кадр'}).click();
  await expect(page.locator('#gallery-lightbox-image')).toHaveAttribute('src',/0243/);
});
test('preview, announcement and undo',async({page})=>{
  await page.goto('/admin');
  await page.fill('#admin-token','test-only');
  await page.click('#admin-connect');
  await page.click('#mobile-preview');
  await expect(page.frameLocator('#preview-window iframe').locator('.hero-logo')).toBeVisible();
  await page.click('#preview-dialog button');
  await page.getByText('Акція над прайсом').click();
  await page.fill('[name=message]','PAVA 123');
  await page.fill('[name=until]','2099-01-01');
  await expect(page.locator('#announcement-preview')).toHaveText('PAVA 123');
  await page.click('#announcement-form button');
  await page.click('#undo-edit');
  await page.click('.studio-dialog button[value=ok]');
  await expect(page.locator('[name=message]')).toHaveValue('');
});
test('rate comparison, photo links, slideshow and responsive widths',async({page})=>{
  await page.goto('/?photo=IMG_4103.webp');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content',/preview.jpg\?photo=IMG_4103.webp/);
  await expect(page.locator('#gallery-lightbox-image')).toHaveAttribute('src',/4103/);
  await page.click('.play-slides');
  await expect(page.locator('#gallery-lightbox-count')).toHaveText('2 / 40',{timeout:8500});
  await page.click('.play-slides');
  await page.click('.gallery-lightbox-close');
  await page.click('[data-panel=plans]');
  await page.selectOption('#people-count','2');
  await page.selectOption('#look-count','2');
  await expect(page.locator('.plan-result')).toContainText('90 хв');
  await page.selectOption('#plan-to','3');
  await expect(page.locator('#plan-difference')).toContainText('+700 грн');
  await expect(page.locator('.best-rate')).toContainText('19,16');
  await page.keyboard.press('Escape');
  for(const width of [320,360,375,390,414,480,640,768,820,900,901,1024,1180,1280,1440,1920,2560]){
    await page.setViewportSize({width,height:850});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'width '+width).toBe(true);
  }
});
test('quiz, lighting, empty favorites and design snapshot',async({page})=>{
  await page.goto('/');
  await page.evaluate(()=>document.fonts.ready);
  const quiz=page.locator('#quiz-panel');
  await page.click('[data-panel=quiz]');
  await expect(quiz).toHaveScreenshot('quiz.png',{animations:'disabled',maxDiffPixelRatio:.015});
  for(let i=0;i<5;i++)await quiz.locator('button').first().click();
  await expect(quiz.locator('h3')).toContainText('60 хв');
  await expect(quiz.locator('.samples a')).toHaveCount(3);
  await quiz.locator('a').first().click();
  await expect(page.locator('.gallery-lightbox')).toHaveClass(/is-open/);
  await page.keyboard.press('Escape');
  await page.click('[data-panel=compare]');
  await page.locator('.lighting-switch').click();
  const frames=await page.locator('.split-frame img').evaluateAll(images=>images.map(i=>i.src));
  expect(frames[0]).toBe(frames[1]);
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'♡ Обране'}).click();
  await expect(page.locator('#empty-selection')).toBeVisible();
  await page.click('#empty-selection button');
  await expect(page.locator('#studio-gallery .tile:visible')).toHaveCount(6);
});
test('public pages and accessibility',async({page})=>{
  for(const url of ['/','/ideas','/ideas/couple','/en']){
    expect((await page.goto(url)).status()).toBe(200);
    await page.evaluate(()=>document.fonts.ready);
    await expect(page.locator('h1')).toHaveCount(1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const {violations}=await new AxeBuilder({page}).analyze();
    expect(violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
  }
});
test('public fallback works offline',async({page,context,browserName})=>{
  test.skip(browserName!=='chromium','Offline emulation via Chromium');
  await page.goto('/');
  await page.evaluate(()=>navigator.serviceWorker.ready);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await context.setOffline(true);
  try{
    await page.goto('/ideas/movement');
    await expect(page.locator('h1')).toHaveText('Немає з’єднання');
    await page.goto('/en/ideas/movement');
    await expect(page.locator('h1')).toHaveText('You’re offline');
    await page.goto('/en?photo=IMG_9679.webp');
    await expect(page.locator('h1')).toHaveText('You’re offline');
  }finally{await context.setOffline(false);}
  await page.click('#retry');
  await expect(page.locator('#gallery-lightbox-image')).toHaveAttribute('src',/IMG_9679/);
});
test('light hero, high-resolution photo and four-backdrop comparison',async({page})=>{
  await page.goto('/');
  await page.click('.theme-switch');
  await page.click('#theme-options [data-mode=light]');
  await page.reload();
  await expect(page.locator('.hero-logo')).toHaveAttribute('src',/^\/images\/pava-logo\.svg(?:\?v=\d+)?$/);
  await expect.poll(()=>page.locator('.hero').evaluate(hero=>getComputedStyle(hero,'::before').backgroundImage)).toContain('hero-light-');
  await page.locator('#studio-gallery .open-frame:visible').first().click();
  const image=page.locator('#gallery-lightbox-image');
  await expect.poll(()=>image.evaluate(i=>i.complete&&i.naturalWidth)).toBeGreaterThan(1200);
  await image.click();
  await expect(page.locator('.gallery-lightbox-close')).toBeHidden();
  await image.click();
  await page.click('.gallery-lightbox-close');
  await page.click('[data-panel=compare]');
  await page.click('.backdrop-toggle');
  const backdrops=page.locator('#backdrop-grid button');
  await expect(backdrops).toHaveCount(4);
  await backdrops.nth(3).click();
  await backdrops.nth(1).click();
  await expect(page.locator('.split-frame img').first()).toHaveAttribute('alt','Коричневий фон');
  await expect(page.locator('.split-frame img').last()).toHaveAttribute('alt','Чорний фон');
});
test('data saving limits the opener and large photos',async({page})=>{
  await page.setExtraHTTPHeaders({'Save-Data':'on'});
  const requests=[];
  page.on('request',r=>requests.push(r.url()));
  await page.goto('/');
  await expect(page.locator('.film-toggle')).toBeHidden();
  await page.locator('#studio-gallery .open-frame:visible').first().click();
  await expect(page.locator('#gallery-lightbox-image')).toHaveAttribute('src',/\/photo\/640\//);
  expect(requests.filter(url=>/\/images\/viewer\/|\/thumb\/|hero-(?:9679-)?(?:wide|hd)/.test(url))).toEqual([]);
});
