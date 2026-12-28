const {test,expect}=require('@playwright/test');

async function drag(target,dy,{cancel=false,dx=0}={}){
  return target.evaluate((el,{dy,cancel,dx})=>{
    const dialog=el.closest('dialog,.booking-modal-dialog');
    const rect=el.getBoundingClientRect();
    const start={clientX:rect.left+rect.width/2,clientY:rect.top+12};
    const end={clientX:start.clientX+dx,clientY:start.clientY+dy};
    const emit=(type,touch)=>el.dispatchEvent(Object.assign(
      new Event(type,{bubbles:true,cancelable:true}),
      {touches:type==='touchend'||type==='touchcancel'?[]:[touch],changedTouches:[touch]}
    ));
    emit('touchstart',start);
    const intercepted=!emit('touchmove',end);
    const offset=parseFloat(dialog.style.getPropertyValue('--pull-y'))||0;
    emit(cancel?'touchcancel':'touchend',end);
    return {intercepted,offset,reset:!dialog.style.getPropertyValue('--pull-y')};
  },{dy,cancel,dx});
}

test('a sheet follows the finger and respects cancellation, scroll and reduced motion',async({page})=>{
  await page.setViewportSize({width:375,height:650});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/');
  await page.click('[data-panel=equipment]');
  const sheet=page.locator('#equipment-window');
  const header=sheet.locator('header');
  await expect(sheet).toHaveAttribute('open','');
  expect(await drag(header,30)).toMatchObject({intercepted:true,offset:27,reset:true});
  const second=await drag(header,130,{cancel:true});
  expect(second.reset).toBe(true);
  expect(second.offset).toBeGreaterThanOrEqual(117);
  expect(second.offset).toBeLessThanOrEqual(144);
  expect((await drag(header,130,{dx:150})).intercepted).toBe(false);
  await expect(sheet).toHaveAttribute('open','');
  await sheet.evaluate(el=>{el.scrollTop=80;});
  expect((await drag(sheet,120)).intercepted).toBe(false);
  await expect(sheet).toHaveAttribute('open','');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>matchMedia('(prefers-reduced-motion:reduce)').matches);
  expect(await drag(header,130)).toMatchObject({intercepted:true,offset:0,reset:true});
  await expect(sheet).not.toHaveAttribute('open','');
});

test('landscape booking drag ignores form controls and closes from the top',async({page})=>{
  await page.setViewportSize({width:760,height:340});
  await page.goto('/#booking');
  const panel=page.locator('#booking-modal .booking-modal-dialog');
  await expect(panel).toBeVisible();
  expect((await drag(panel.locator('select').first(),140)).intercepted).toBe(false);
  await panel.evaluate(el=>{el.scrollTop=0;});
  expect((await drag(panel,125)).intercepted).toBe(true);
  await expect(page.locator('#booking-modal')).toHaveAttribute('aria-hidden','true');
});
