const {test,expect}=require('@playwright/test');
test('gallery, calendar, menu, rotation and enlarged text',async({page})=>{
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto('/');
  await page.evaluate(()=>document.fonts.ready);
  await expect(page.locator('#matches')).toContainText('36');
  await page.selectOption('#genre','pets');
  await expect(page.locator('#studio-gallery .tile:visible')).toHaveCount(1);
  await page.selectOption('#genre','');
  await page.locator('#studio-gallery .tile').first().click();
  await page.locator('.gallery-lightbox-prev').click();
  await expect(page.locator('#gallery-lightbox-count')).toHaveText('36 / 36');
  await page.locator('#book-photo').click();
  await page.selectOption('#booking-package','60');
  await page.locator('.times button').first().click();
  await page.getByText('Далі: контакти').click();
  await expect(page.locator('[name=notes]')).toHaveValue(/webp/);
  await page.locator('#booking-modal [data-open-rules]').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#booking-modal')).toHaveClass(/is-open/);
  await page.keyboard.press('Escape');
  await page.evaluate(()=>document.documentElement.style.fontSize='125%');
  for(const [width,height] of [[320,640],[844,390],[901,720],[1400,900]]){
    await page.setViewportSize({width,height});
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    if(width<900){
      await page.click('.nav-burger');
      await page.keyboard.press('Escape');
      await expect(page.locator('.nav-burger')).toBeFocused();
    }
  }
  expect(errors).toEqual([]);
});
test('slow studio API and delayed pictures',async({page})=>{
  await page.route('**/api/studio',async route=>{await new Promise(r=>setTimeout(r,1500));await route.continue();});
  await page.route('**/images/**',async route=>{await new Promise(r=>setTimeout(r,500));await route.continue();});
  await page.goto('/',{waitUntil:'domcontentloaded'});
  await page.locator('.price-popular a').click();
  await expect(page.locator('.times button').first()).toBeVisible();
  await expect(page.locator('.reviews-dot').first()).toBeAttached();
});
