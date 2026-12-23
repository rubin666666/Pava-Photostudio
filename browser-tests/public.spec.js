const {test,expect}=require('@playwright/test');
const AxeBuilder=require('@axe-core/playwright').default;
test.use({reducedMotion:'reduce'});
test('quiz, lighting, empty favorites and design snapshot',async({page})=>{
  await page.goto('/');
  await page.evaluate(()=>document.fonts.ready);
  const quiz=page.locator('#quiz-panel');
  await expect(quiz).toHaveScreenshot('quiz.png',{animations:'disabled',maxDiffPixelRatio:.015});
  for(let i=0;i<5;i++)await quiz.locator('button').first().click();
  await expect(quiz.locator('h3')).toContainText('60 хв');
  await expect(quiz.locator('.samples a')).toHaveCount(3);
  await quiz.locator('a').first().click();
  await expect(page.locator('.gallery-lightbox')).toHaveClass(/is-open/);
  await page.keyboard.press('Escape');
  await page.locator('.lighting-switch').click();
  const frames=await page.locator('.split-frame img').evaluateAll(images=>images.map(i=>i.src));
  expect(frames[0]).toBe(frames[1]);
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
  }finally{await context.setOffline(false);}
});
