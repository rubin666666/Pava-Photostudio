const {test,expect}=require('@playwright/test');
test.use({serviceWorkers:'block'});

test('owner session survives reload, reports anonymous Telegram intents and logs out',async({page,context})=>{
  await context.route('https://t.me/**',r=>r.abort());
  await page.goto('/');
  const events=['telegram-gift','telegram-contact','telegram-booking'];
  const reports=events.map(name=>page.waitForRequest(r=>r.url().endsWith('/api/public-event/'+name)));
  // Exercise the actual link handlers without opening Telegram.
  await page.evaluate(()=>{
    document.addEventListener('click',e=>e.preventDefault(),true);
    document.querySelector('#gift-order').click();
    document.querySelector('a[aria-label="Telegram"]').click();
    document.dispatchEvent(new Event('pava:telegram-booking'));
  });
  for(const r of await Promise.all(reports)){
    expect(r.postData()).toBeNull();
    expect(r.headers().referer).toBeUndefined();
    expect(r.headers().cookie).toBeUndefined();
    expect((await r.response()).status()).toBe(204);
  }
  await page.goto('/admin');
  await page.fill('#admin-token','test-only');
  await page.click('#admin-connect');
  await expect(page.locator('#schedule-grid button')).toHaveCount(24);
  await page.reload();
  await expect(page.locator('#site-counts')).toContainText(/Telegram · сертифікат · [1-9]/);
  expect(await page.evaluate(()=>sessionStorage.getItem('pavaAdminToken'))).toBeNull();
  await page.click('#admin-logout');
  await expect(page.locator('#admin-token')).toBeVisible();
  expect((await page.request.get('/api/admin/blocks')).status()).toBe(401);
});

test('do not track suppresses public visit and contact reports',async({page})=>{
  const events=[];
  await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  page.on('request',r=>{if(/\/api\/(view|public-event)/.test(r.url()))events.push(r.url());});
  await page.goto('/en');
  await page.evaluate(()=>document.dispatchEvent(new Event('pava:telegram-booking')));
  expect(events).toEqual([]);
});
