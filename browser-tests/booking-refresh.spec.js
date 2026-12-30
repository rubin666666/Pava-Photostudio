const {test,expect}=require('@playwright/test');
test.use({serviceWorkers:'block',reducedMotion:'reduce'});

const tomorrow=date=>new Date(Date.parse(date)+86400000).toISOString().slice(0,10);
async function openDraft(page){
  await page.goto('/en');
  await page.locator('.price-popular a').click();
  await page.getByRole('button',{name:'Nearest available time'}).click();
  await page.getByRole('button',{name:'Next: details'}).click();
}

test('nearest compatible time advances weeks and selects the correct period',async({page})=>{
  let packageId;
  await page.route('**/api/booking/nearest?*',async route=>{
    packageId=new URL(route.request().url()).searchParams.get('packageId');
    const {today,lastDate}=await (await route.fetch()).json();
    const day=n=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10);
    const days=Array.from({length:7},(_,i)=>({date:day(i+14),busy:['10:00'],slots:i===3?['18:00']:[]}));
    await route.fulfill({json:{today,lastDate,days}});
  });
  await page.goto('/');
  await page.locator('[data-package-id="120"]').first().click();
  await page.getByRole('button',{name:'Найближчий вільний час'}).click();
  await expect(page.locator('.times [aria-pressed=true]')).toHaveText('18:00');
  await expect(page.locator('.times [aria-pressed=true]')).toBeVisible();
  expect(packageId).toBe('120');
  await page.getByRole('button',{name:'Далі: деталі'}).click();
  await expect(page.locator('#session-message')).toHaveValue(/18:00–20:00/);
});

test('reload rechecks a tab-local draft; copy includes details and never opens Telegram',async({page,context})=>{
  let links=0;
  await context.route('https://t.me/**',r=>{links++;return r.abort();});
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
    writeText:async text=>{window.copied=text;}
  }}));
  await openDraft(page);
  await page.selectOption('#session-tone','red');
  await page.fill('#party-size','7');
  await page.fill('#party-under-three','1');
  await page.fill('[name=notes]','Test draft');
  const original=await page.inputValue('#session-message');
  await page.reload();
  await expect(page.locator('#session-details')).toBeVisible();
  await expect(page.locator('#session-message')).toHaveValue(original);
  await page.click('#copy-session');
  expect(await page.evaluate(()=>window.copied)).toBe(original);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain('Test draft');
  const other=await context.newPage();
  await other.goto('/en#booking');
  await expect(other.locator('[name=notes]')).toHaveValue('');
  await other.close();
  await page.route('**/api/booking/week?*',async route=>{
    const data=await (await route.fetch()).json();
    for(const day of data.days)day.slots=[];
    await route.fulfill({json:data});
  });
  await page.reload();
  await expect(page.locator('#form-status')).toContainText('no longer available');
  await expect(page.locator('#booking-time')).toHaveValue('');
  await expect(page.locator('[name=notes]')).toHaveValue('Test draft');
  await page.click('#close-booking-modal');
  expect(await page.evaluate(()=>sessionStorage.getItem('pava-booking-v1'))).toBeNull();
  expect(links).toBe(0);
});

test('visible overnight tab refreshes the day and prices without resetting a valid draft',async({page},info)=>{
  test.skip(info.project.name!=='desktop');
  await page.clock.install();
  await openDraft(page);
  await page.fill('[name=notes]','Keep me');
  const date=await page.inputValue('#booking-date');
  const data=await (await page.request.get('/api/booking/config')).json();
  data.today=tomorrow(data.today);
  data.lastDate=tomorrow(data.lastDate);
  data.packages.find(p=>p.id==='60').priceUah=1800;
  await page.route('**/api/booking/config',route=>route.fulfill({json:data}));
  await page.clock.fastForward(61000);
  await expect(page.locator('#form-status')).toContainText('price has changed');
  await expect(page.locator('.price-popular .price-line')).toHaveText('1,800 UAH');
  await expect(page.locator('.week button').first()).toHaveAttribute('aria-current','date');
  await expect(page.locator('.week button').first()).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#booking-date')).toHaveValue(date);
  await expect(page.locator('#session-message')).toHaveValue(/1,800 UAH[\s\S]*Keep me/);
  await page.clock.fastForward(30*60000);
  expect(await page.evaluate(()=>sessionStorage.getItem('pava-booking-v1'))).toBeNull();
});
