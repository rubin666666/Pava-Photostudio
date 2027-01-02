const {test,expect}=require('@playwright/test');

test('mobile header keeps its size and scroll direction when the browser toolbar moves',async({page,isMobile})=>{
  test.skip(!isMobile,'Mobile navigation only');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/');
  await page.evaluate(()=>document.fonts.ready);
  const header=page.locator('.top-nav');
  const dimensions=()=>header.evaluate(el=>[el.offsetHeight,el.querySelector('.nav-logo').offsetWidth]);
  const initial=await dimensions();
  const scroll=top=>page.evaluate(async y=>{
    window.scrollTo({top:y,behavior:'instant'});
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  },top);
  await scroll(100);
  await expect(header).toHaveClass(/carrying-logo/);
  const {width,height}=page.viewportSize();
  await scroll(height+100);
  await expect(header).toHaveClass(/receding/);
  await page.setViewportSize({width,height:height-45});
  await scroll(height+150);
  await expect(header).toHaveClass(/receding/);
  await scroll(height+90);
  await expect(header).not.toHaveClass(/receding/);
  await expect(page.locator('.dock')).toHaveCSS('opacity','1');
  expect(await dimensions()).toEqual(initial);
  await scroll(0);
  await expect(header).toHaveClass(/at-cover/);
  await expect(page.locator('.hero-brand')).toBeVisible();
});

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

test('landscape phone keeps the dock and a tapped link does not pin it',async({page,isMobile})=>{
  test.skip(!isMobile,'Touch layout');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await page.setViewportSize({width:932,height:430});
  await page.evaluate(()=>document.fonts.ready);
  const dock=page.locator('.dock');
  await page.locator('#pricing').evaluate(el=>el.scrollIntoView({behavior:'instant'}));
  await expect(dock).toHaveClass(/retracted/);
  await page.evaluate(()=>window.scrollBy({top:-60,behavior:'instant'}));
  await expect(dock).toHaveCSS('opacity','1');
  const link=dock.locator('a[href="#gallery"]');
  await link.tap();
  await expect(page).toHaveURL(/#gallery$/);
  // Let the scroll event and the dock's animation frame commit before
  // reversing direction. Otherwise the browser coalesces the two scrolls.
  await page.evaluate(async()=>{
    window.scrollBy({top:110,behavior:'instant'});
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  });
  await expect(dock).toHaveCSS('opacity','0');
  await page.evaluate(()=>window.scrollBy({top:-40,behavior:'instant'}));
  await expect(dock).toHaveCSS('opacity','1');
  await page.setViewportSize({width:430,height:932});
  await expect(dock).toBeVisible();
});
