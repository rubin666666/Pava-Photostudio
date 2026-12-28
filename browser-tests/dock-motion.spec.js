const {test,expect}=require('@playwright/test');

test('mobile dock responds to deliberate scrolls and keyboard focus',async({page,isMobile,browserName})=>{
  test.skip(!isMobile,'Mobile navigation only');
  await page.goto('/');
  await page.evaluate(()=>document.fonts.ready);
  const dock=page.locator('.dock');
  const scroll=top=>page.evaluate(y=>window.scrollTo({top:y,behavior:'instant'}),top);
  const middle=await page.locator('#pricing').evaluate(el=>el.getBoundingClientRect().top+scrollY);
  await expect(dock).toBeHidden();
  await scroll(middle);
  await expect(dock).toHaveClass(/retracted/);
  await scroll(middle-60);
  await expect(dock).toHaveCSS('opacity','1');
  await scroll(middle-50);
  await expect(dock).not.toHaveClass(/retracted/);
  await scroll(middle+60);
  await expect(dock).toHaveCSS('opacity','0');
  await expect(dock).toHaveCSS('pointer-events','none');
  await dock.locator('a').first().focus();
  // WebKit on iOS omits links from the default Tab order.
  if(browserName==='webkit')await dock.locator('a').nth(1).focus();
  else await page.keyboard.press('Tab');
  await expect(dock.locator('a').nth(1)).toBeFocused();
  await expect(dock).toHaveCSS('opacity','1');
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(dock).toHaveCSS('transition-duration','0s');
  await scroll(0);
  await expect(dock).toBeHidden();
  await scroll(Number.MAX_SAFE_INTEGER);
  await expect(dock).toBeHidden();
});
