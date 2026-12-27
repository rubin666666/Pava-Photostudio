const {test,expect}=require('@playwright/test');
test('contact sheet, album drag, JPEG, Back and swipe',async({page})=>{
  await page.goto('/');
  await page.click('[data-panel=layouts]');
  await page.getByText('Контактний аркуш',{exact:true}).click();
  const tiles=page.locator('#studio-gallery.contact-sheet .tile:visible');
  expect(await tiles.count()).toBeGreaterThan(20);
  for(let i=0;i<2;i++)await tiles.nth(i).locator('.tile-heart').click();
  await page.click('[data-panel=collection]');
  const images=page.locator('.album-grid img');
  const first=await images.first().getAttribute('src');
  await images.first().dragTo(images.last());
  await expect(images.last()).toHaveAttribute('src',first);
  const download=page.waitForEvent('download');
  await page.click('.album-actions button:first-child');
  expect((await download).suggestedFilename()).toBe('PAVA.jpg');
  await page.goBack();
  await expect(page.locator('#collection-window')).not.toBeVisible();
  const viewer=page.locator('.gallery-lightbox');
  await tiles.first().locator('.open-frame').click();
  await expect(viewer).toHaveClass(/is-open/);
  await page.waitForFunction(()=>history.state?.pavaLayer);
  await page.goBack();
  await expect(viewer).not.toHaveClass(/is-open/);
  await tiles.first().locator('.open-frame').click();
  await page.locator('#gallery-lightbox-preview').evaluate(el=>{
    for(const [type,y] of [['touchstart',80],['touchmove',160],['touchend',250]]){
      const touch={clientX:130,clientY:y};
      el.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{touches:type==='touchend'?[]:[touch],changedTouches:[touch]}));
    }
  });
  await expect(viewer).not.toHaveClass(/is-open/);
});
