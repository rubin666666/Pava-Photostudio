const {test,expect}=require('@playwright/test');
test.use({serviceWorkers:'block',reducedMotion:'reduce'});

async function openSlot(page,route='/',minutes=60) {
  await page.goto(route);
  await page.locator('[data-package-id="'+minutes+'"]').first().click();
  await page.locator('.week button').nth(1).click();
  await page.locator('.times button:visible:enabled').first().click();
  await page.getByRole('button',{name:/Next: details|Далі: деталі/}).click();
}

test('totals for every duration, children and extra guests match the Telegram link', async({page})=>{
  const handoffs=[];
  await page.route('https://t.me/**',route=>{
    handoffs.push(new URL(route.request().url()));
    return route.fulfill({status:204});
  });
  for(const [minutes,price,end] of [[30,959,'09:30'],[60,1599,'10:00'],[90,1999,'10:30'],[120,2299,'11:00']]){
    await openSlot(page,minutes===60||minutes===120?'/en':'/',minutes);
    const total=page.locator('#booking-summary-price');
    const message=page.locator('#session-message');
    const copy=page.locator('#copy-session');
    await page.fill('#party-size','3');
    await page.fill('#party-under-three','4');
    await expect(copy).toBeDisabled();
    await expect(message).toHaveValue('');
    for(const [people,children,extra] of [[4,0,0],[5,0,1],[5,1,0],[6,2,0],[7,1,2]]){
      await page.fill('#party-size',String(people));
      await page.fill('#party-under-three',String(children));
      await expect(copy).toBeEnabled();
      expect(Number((await total.innerText()).replace(/\D/g,''))).toBe(price+149*extra);
      expect(await message.inputValue()).toContain(await total.innerText());
    }
    await page.fill('[name=notes]','Портрет & сім’я + фото #1');
    const draft=await message.inputValue();
    expect(draft).toContain('09:00–'+end);
    expect(draft).toContain('2 × 149');
    const next=handoffs.length+1;
    await page.click('#booking-submit');
    await expect.poll(()=>handoffs.length).toBe(next);
    expect(handoffs.at(-1).pathname).toBe('/pavaphoto');
    expect(handoffs.at(-1).searchParams.get('text')).toBe(draft);
  }
});

test('retry after network loss preserves package, updated price needs confirmation',async({page})=>{
  let handoffs=0;
  await page.route('https://t.me/**',r=>{handoffs++;return r.abort();});
  await page.route('**/api/booking/config',r=>r.abort(),{times:1});
  await page.goto('/en');
  await page.locator('.price-popular a').click();
  await page.click('#retry-prices');
  await expect(page.locator('#booking-package')).toHaveValue('60');
  await page.locator('.week button').nth(1).click();
  await page.locator('.times button:visible:enabled').first().click();
  await page.getByRole('button',{name:/Next: details/}).click();
  await page.route('**/api/booking/availability?*',r=>r.abort(),{times:1});
  await page.click('#booking-submit');
  await expect(page.locator('#form-status')).toContainText('Could not check');
  await expect(page.locator('#copy-session')).toBeEnabled();
  await page.route('**/api/booking/config',async r=>{
    const data=await (await r.fetch()).json();
    data.packages.find(x=>x.id==='60').priceUah=1800;
    await r.fulfill({json:data});
  });
  await page.click('#booking-submit');
  await expect(page.locator('#form-status')).toContainText('price has changed');
  await expect(page.locator('#session-message')).toHaveValue(/1,800 UAH/);
  expect(handoffs).toBe(0);
});

test('editing a slot clears stale details and repeated taps open one draft',async({page})=>{
  const sent=[];
  await page.route('https://t.me/**',r=>{
    sent.push(new URL(r.request().url()).searchParams.get('text'));
    return r.fulfill({status:204});
  });
  await openSlot(page);
  await page.selectOption('#session-tone','red');
  await page.fill('#party-size','6');
  await page.fill('#party-under-three','1');
  await page.fill('[name=notes]','Потрібен стілець');
  const initial=await page.inputValue('#booking-date');
  await page.getByRole('button',{name:/Змінити час/}).click();
  // The test server only publishes tomorrow. Simulate a second available day.
  await page.route('**/api/booking/week?*',async r=>{
    const data=await (await r.fetch()).json();
    Object.assign(data.days[2],{slots:['09:00'],busy:[]});
    await r.fulfill({json:data});
  });
  await page.route('**/api/booking/availability?*',r=>r.fulfill({json:{slots:['09:00']}}));
  await page.selectOption('#booking-package','90');
  await page.locator('.week button').nth(2).click();
  await expect(page.locator('#booking-time')).toHaveValue('');
  await expect(page.locator('#session-message')).toHaveValue('');
  const date=await page.inputValue('#booking-date');
  expect(date).not.toBe(initial);
  await page.locator('.times button:visible:enabled').first().click();
  await page.getByRole('button',{name:/Далі: деталі/}).click();
  const draft=await page.inputValue('#session-message');
  expect(draft).toContain('Дата: '+date.split('-').reverse().join('.'));
  expect(draft).toContain('09:00–10:30');
  expect(draft).toContain('Фон: Червоний');
  expect(draft).toContain('Коментар: Потрібен стілець');
  expect(draft).toContain('1 × 149');
  await page.locator('#booking-submit').evaluate(b=>{b.click();b.click();});
  await expect.poll(()=>sent.length).toBe(1);
  await page.locator('#booking-submit').evaluate(b=>b.click());
  await expect(page.locator('#booking-submit')).toBeEnabled();
  expect(sent).toEqual([draft]);
});

test('closing time booking and manual copy when the Telegram app is unavailable',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
    writeText:async()=>{throw new Error('Clipboard unavailable');}
  }}));
  const drafts=[];
  await page.route('https://t.me/**',r=>{
    drafts.push(new URL(r.request().url()).searchParams.get('text'));
    return r.fulfill({status:204});
  });
  await page.goto('/en');
  await page.locator('[data-package-id="120"]').first().click();
  await page.locator('.week button').nth(1).click();
  // Desktop shows the entire day; only narrow calendars have period filters.
  const evening=page.getByRole('button',{name:'Evening',exact:true});
  if(await evening.isVisible())await evening.click();
  await page.locator('.times button:visible:enabled').last().click();
  await page.getByRole('button',{name:/Next: details/}).click();
  await page.click('#booking-submit');
  await expect.poll(()=>drafts.length).toBe(1);
  expect(drafts[0]).toContain('19:00–21:00 (Dnipro)');
  await page.click('#copy-session');
  const selected=field=>field.value.slice(field.selectionStart,field.selectionEnd);
  expect(await page.locator('#session-message').evaluate(selected)).toEqual(drafts[0]);
  await page.keyboard.press('Escape');
  await page.locator('#pricing [data-panel=gift]').click();
  await page.fill('#gift-name','Alex');
  await page.click('#copy-gift');
  const gift=await page.locator('#gift-text').evaluate(selected);
  expect(gift).toContain('Recipient: Alex');
  expect(gift).toBe(new URL(await page.getAttribute('#gift-order','href')).searchParams.get('text'));
});

test('two visitors can request the same slot, but neither reserves it',async({page,context})=>{
  const other=await context.newPage();
  const handoffs=[];
  await context.route('https://t.me/**',r=>{
    handoffs.push(new URL(r.request().url()).searchParams.get('text'));
    return r.fulfill({status:204});
  });
  await Promise.all([page,other].map(p=>openSlot(p)));
  const date=await page.inputValue('#booking-date');
  await Promise.all([page,other].map(p=>p.click('#booking-submit')));
  await expect.poll(()=>handoffs.length).toBe(2);
  expect(handoffs[0]).toEqual(handoffs[1]);
  const day=await (await page.request.get('/api/booking/availability?date='+date+'&packageId=60')).json();
  expect(day.slots).toContain('09:00');
});
