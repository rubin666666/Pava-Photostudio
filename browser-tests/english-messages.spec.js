const {test,expect}=require('@playwright/test');
test.use({reducedMotion:'reduce',serviceWorkers:'block'});

test('English booking translates conflicts and hides technical errors',async({page})=>{
  let attempt=0;
  await page.route('**/api/booking/orders',route=>{
    if(++attempt===1)return route.fulfill({status:409,json:{error:'Час щойно зайняли.'}});
    if(attempt===2)return route.fulfill({status:500,json:{error:'Невідома помилка'}});
    return route.abort();
  });
  await page.route('**/api/booking/week?*',route=>route.fulfill({
    json:[{date:new URL(route.request().url()).searchParams.get('date'),slots:['12:00']}]
  }));
  await page.goto('/en');
  await page.click('.price-popular a');
  await page.locator('.calendar .times button').first().click();
  await page.getByText('Next: contact details',{exact:false}).click();
  await page.fill('#booking-form [name=name]','Guest');
  await page.fill('#booking-form [name=phone]','+380000000000');
  for(const expected of ['Someone just booked this slot','Could not create booking','Could not confirm your reservation']){
    await page.click('#booking-submit');
    await expect(page.locator('#form-status')).toContainText(expected);
    await expect(page.locator('#booking-submit')).toBeEnabled();
  }
});

test('English payment results distinguish expired, cancelled and missing bookings',async({page})=>{
  await page.route('**/api/booking/manage',route=>route.fulfill({status:404}));
  const url='**/api/booking/orders/sample/status';
  for(const [status,expected] of [['expired','has expired'],['cancelled','has been cancelled'],['missing','Booking not found']]){
    await page.route(url,route=>route.fulfill(status==='missing'?
      {status:404,json:{error:'Бронювання не знайдено.'}}:{json:{status}}),{times:1});
    await page.goto('/en?order=sample');
    await expect(page.locator('.visit')).toContainText(expected);
    await expect(page.locator('.visit')).not.toContainText(/[а-яіїє]/i);
  }
});
