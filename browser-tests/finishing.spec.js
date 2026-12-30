const {test,expect}=require('@playwright/test');

test('portrait hero holds its position across themes and rotating words',async({page},info)=>{
  test.skip(info.project.name!=='iphone');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await page.evaluate(()=>document.fonts.ready);
  await page.locator('.hero-logo').evaluate(img=>img.decode());
  for(const [width,height] of [[375,812],[393,852],[402,874],[430,932],[440,956]]){
    await page.setViewportSize({width,height});
    const positions=await page.evaluate(()=>{
      const word=document.querySelector('#typed-word');
      const results=[];
      for(const theme of ['dark','light']){
        document.documentElement.dataset.theme=theme;
        for(const label of ['свобода','магія','емоція','історія']){
          word.textContent=label;
          results.push(['.hero-title','.subtitle','#typed-word','.hero-actions'].map(selector=>{
            const {x,y,width,height}=document.querySelector(selector).getBoundingClientRect();
            return [x,y,width,height];
          }));
        }
      }
      return results;
    });
    for(const bounds of positions)expect(bounds).toEqual(positions[0]);
    expect(positions[0][1][3]).toBeLessThan(30);
  }
});

test('whole words rotate, pause and respect reduced motion',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/');
  const word=page.locator('#typed-word');
  const pause=page.locator('.film-toggle');
  await expect(pause).toBeVisible();
  await expect(word).toHaveText('магія',{timeout:10000});
  await pause.click();
  await expect(page.locator('.hero')).toHaveClass(/paused/);
  await expect(pause).toHaveAccessibleName('Відновити зміну фото й тексту');
  await pause.click();
  await expect(word).toHaveText('емоція',{timeout:10000});
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(pause).toBeHidden();
  await expect(page.locator('.hero-film img')).toHaveCount(0);
  expect(await word.evaluate(el=>el.getAnimations().length)).toBe(0);
});

test('contact buttons copy the visible details and offer a manual fallback',async({page})=>{
  await page.addInitScript(()=>{
    // Do not touch the system clipboard.
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{
      if(window.denyCopy)throw new Error('denied');
      window.copied=value;
    }}});
  });
  await page.goto('/en');
  const phone=page.getByRole('button',{name:'Copy phone number'});
  const address=page.getByRole('button',{name:'Copy address'});
  await phone.click();
  expect(await page.evaluate(()=>window.copied)).toBe('+380688961808');
  await address.click();
  const value=(await page.locator('.footer address').innerText()).trim().replace(/\s*\n\s*/g,', ');
  expect(await page.evaluate(()=>window.copied)).toBe(value);
  await page.evaluate(()=>{window.denyCopy=true;});
  await address.click();
  await expect(page.getByRole('dialog').getByRole('textbox')).toHaveValue(value);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('changing daytime never submits a hidden time',async({page,isMobile})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await page.locator('.price-popular a').click();
  // Tomorrow is independent of the time on the test machine.
  await page.locator('.week button').nth(1).click();
  const slots=page.locator('.times button:visible');
  const periods=page.locator('.day-periods');
  if(!isMobile){
    await expect(periods).toBeHidden();
    expect(await slots.count()).toBeGreaterThan(10);
    return;
  }
  await expect(periods).toBeVisible();
  await slots.first().click();
  const next=page.getByRole('button',{name:/Далі: деталі/});
  await expect(next).toBeEnabled();
  await periods.getByRole('button',{name:'Вечір'}).click();
  await expect(page.locator('#booking-time')).toHaveValue('');
  await expect(next).toBeDisabled();
  await expect(slots.first()).toHaveText('17:00');
  await slots.first().click();
  await next.click();
  await page.getByRole('button',{name:/Змінити час/}).click();
  await expect(slots.first()).toBeFocused();
});

test('mobile menu keyboard controls and review navigation',async({page,isMobile})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  if(isMobile){
    const burger=page.locator('.nav-burger');
    await burger.click();
    await burger.press('ArrowDown');
    await expect(page.locator('#site-menu a').first()).toBeFocused();
    await page.keyboard.press('End');
    await expect(page.locator('#site-menu a').last()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(burger).toBeFocused();
    await expect(burger).toHaveAttribute('aria-expanded','false');
  }
  const current=page.locator('#reviews .review-card[aria-hidden=false]');
  const dots=page.locator('#reviews .reviews-dot');
  await dots.first().press('ArrowLeft');
  await expect(dots.last()).toBeFocused();
  await expect(dots.last()).toHaveAttribute('aria-current','true');
  await expect(current).toHaveCount(1);
  await page.locator('[data-reviews-next]').click();
  await expect(dots.first()).toHaveAttribute('aria-current','true');
  await expect(current).toBeVisible();
});
