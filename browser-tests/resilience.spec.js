const {test,expect}=require('@playwright/test');
test.use({serviceWorkers:'block',reducedMotion:'reduce'});

test('slow prices time out and can be retried without reloading',async({page})=>{
  await page.route('**/api/booking/config',async route=>{
    await new Promise(resolve=>setTimeout(resolve,9000));
    await route.abort().catch(()=>{});
  },{times:1});
  await page.goto('/',{waitUntil:'domcontentloaded'});
  await page.click('.price-popular a');
  const retry=page.locator('#retry-prices');
  await expect(retry).toBeVisible({timeout:12000});
  await retry.click();
  await expect(page.locator('#booking-package option')).toHaveCount(5);
  await expect(retry).toBeHidden();
});

test('partial outage: studio updates recover without duplicating slides or disabling booking',async({page})=>{
  let revision=0;
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/api/studio',async route=>{
    if(!revision)return route.fulfill({status:503});
    await route.fulfill({json:{
      discounts:[9,8,7],announcement:revision===1?'July':'',
      reviews:[1,2,3].map(i=>({name:'Guest '+i,text:'Photo '+i})),
      media:[{kind:'gallery',file:'local.webp',tone:'white',genre:'solo',caption:'Local'}],order:[]
    }});
  });
  await page.route('**/local.webp',route=>route.fulfill({path:'public/images/gallery/IMG_4103.webp',contentType:'image/webp'}));
  await page.goto('/en');
  const status=page.locator('#studio-status');
  await expect(status).toBeVisible();
  await expect(page.locator('.discount-block')).toBeHidden();
  await expect(page.locator('#booking-package option')).toHaveCount(5);
  revision=1;
  const reconnect=()=>page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await reconnect();
  await expect(status).toBeHidden();
  await expect(page.locator('#announcement')).toHaveText('July');
  await expect(page.locator('.discount-item').first()).toContainText('9%');
  revision=2;
  await reconnect();
  await expect(page.locator('#announcement')).toBeHidden();
  await expect(page.locator('#studio-gallery img[alt="Local"]')).toHaveCount(1);
  await expect(page.locator('.reviews-dot')).toHaveCount(3);
  await page.click('[data-reviews-next]');
  await expect(page.locator('.review-card[aria-hidden=false]')).toContainText('Photo 2');
  expect(errors).toEqual([]);
});

test('immediate Back after Forward closes the gift before deferred work runs',async({page})=>{
  await page.goto('/');
  await page.click('#pricing [data-panel=gift]');
  await page.waitForFunction(()=>history.state?.overlay==='gift-window');
  await page.goBack();
  const open=()=>page.locator('#gift-window').evaluate(el=>el.open);
  await expect.poll(open).toBe(false);
  // Simulate a busy device: navigation events still arrive while timers are queued.
  const now=Date.now();
  await page.clock.install({time:new Date(now)});
  await page.clock.pauseAt(new Date(now+10000));
  await page.goForward();
  await expect.poll(open).toBe(true);
  await page.goBack();
  await expect.poll(open,{timeout:1800}).toBe(false);
  await page.clock.resume();
  await expect.poll(()=>page.evaluate(()=>history.state?.pavaLayer||0)).toBe(0);
});

test('Back and Forward restore sheets, the current portrait and nested rules',async({page})=>{
  await page.goto('/');
  const layer=n=>page.waitForFunction(n=>(history.state?.pavaLayer||0)===n,n);
  async function roundTrip(selector,verify){
    const overlay=page.locator(selector);
    await expect(overlay).toBeVisible();
    await layer(1);
    await page.goBack();
    await expect(overlay).toBeHidden();
    await page.goForward();
    await expect(overlay).toBeVisible();
    if(verify)await verify();
    await page.goBack();
    await expect(overlay).toBeHidden();
  }
  await page.click('#pricing [data-panel=gift]');
  await roundTrip('#gift-window');
  await page.click('#studio-gallery .open-frame');
  await page.click('.gallery-lightbox-next');
  const count=page.locator('#gallery-lightbox-count');
  const current=await count.textContent();
  await roundTrip('.gallery-lightbox',()=>expect(count).toHaveText(current));
  await page.locator('.price-popular a').click();
  await page.locator('.times button:enabled:visible').first().click();
  await page.getByRole('button',{name:'Далі: деталі'}).click();
  await page.click('#session-details [data-open-rules]');
  await layer(2);
  await page.goBack();
  await expect(page.locator('#rules-modal')).toBeHidden();
  await expect(page.locator('#session-details')).toBeVisible();
  await page.goForward();
  await expect(page.locator('#rules-modal')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#session-details')).toBeVisible();
});
