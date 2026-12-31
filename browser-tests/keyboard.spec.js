const {test,expect}=require('@playwright/test');
test.use({serviceWorkers:'block',reducedMotion:'reduce'});

// A software keyboard can shrink and pan the visible area without resizing the page.
async function keyboard(page,height,top=0){
  await page.evaluate(({height,top})=>{
    Object.defineProperties(visualViewport,{
      height:{configurable:true,value:height},
      offsetTop:{configurable:true,value:top}
    });
    visualViewport.dispatchEvent(new Event('resize'));
    visualViewport.dispatchEvent(new Event('scroll'));
  },{height,top});
}

async function visibleAboveKeyboard(control){
  await expect.poll(()=>control.evaluate(node=>{
    const rect=node.getBoundingClientRect();
    const {offsetTop,height}=visualViewport;
    const x=rect.left+rect.width/2;
    return rect.top>=offsetTop && rect.bottom<=offsetTop+height &&
      [rect.top+4,rect.bottom-4].every(y=>node.contains(document.elementFromPoint(x,y)));
  }),{timeout:2000}).toBe(true);
}

for(const [width,height,remaining] of [[375,667,320],[844,390,135]]){
  test('keyboard keeps booking and gift controls reachable at '+width+'px',async({page},info)=>{
    test.skip(info.project.name==='desktop','Touch screens');
    await page.setViewportSize({width,height});
    await page.goto('/');
    await page.locator('[data-package-id="60"]').first().click();
    await page.locator('.week button').nth(1).click();
    await page.locator('.times button:visible:enabled').first().click();
    await page.getByRole('button',{name:/Далі: деталі/}).click();
    for(const [panel,first,last,action] of [
      ['.booking-modal-dialog','#party-size','[name=notes]','#booking-submit'],
      ['#gift-window','#gift-name','#gift-wish','#gift-order']
    ]){
      if(panel==='#gift-window')await page.click('#pricing [data-panel=gift]');
      const dialog=page.locator(panel).filter({visible:true});
      const initial=await dialog.evaluate(el=>el.clientHeight);
      await page.locator(first).focus();
      await keyboard(page,remaining,32);
      await visibleAboveKeyboard(page.locator(first));
      await page.fill(last,'Тест');
      await visibleAboveKeyboard(page.locator(last));
      await page.locator(action).evaluate(el=>el.scrollIntoView({block:'center'}));
      await visibleAboveKeyboard(page.locator(action));
      await keyboard(page,height);
      await expect.poll(()=>dialog.evaluate(el=>el.clientHeight)).toBe(initial);
      await expect(page.locator(last)).toHaveValue('Тест');
      await page.keyboard.press('Escape');
    }
  });
}
