const {test,expect}=require('@playwright/test');

test('the large logo shrinks into a stable menu slot and returns on scroll',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/');
  await page.evaluate(()=>document.fonts.ready);
  const nav=page.locator('.top-nav');
  const brand=page.locator('.hero-brand');
  const logo=page.locator('.nav-logo');
  const scroll=y=>page.evaluate(top=>window.scrollTo({top,behavior:'instant'}),y);
  const original=await brand.boundingBox();
  const slot=await logo.boundingBox();
  await scroll(Math.round((original.y+original.height/2)*.5));
  await expect(nav).toHaveClass(/carrying-logo/);
  await expect(brand).toBeHidden();
  const moving=await logo.boundingBox();
  expect(moving.width).toBeGreaterThan(slot.width);
  expect(moving.width).toBeLessThan(original.width);
  await scroll(Math.round(original.y+original.height*.75));
  await expect(nav).toHaveClass(/brand-lands/);
  await expect(brand).toBeHidden();
  await expect(logo).toHaveCSS('transform','none');
  await scroll(0);
  await expect(nav).toHaveClass(/at-cover/);
  await expect(brand).toBeVisible();
});

for(const path of ['/','/en']){
  test(`cover selection, pause, theme and reduced motion on ${path}`,async({page})=>{
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.goto(path);
    const hero=page.locator('.hero');
    const steps=hero.locator('.film-step');
    const controls=hero.locator('.film-controls');
    const click=async button=>{
      await expect(button).toBeInViewport();
      const {x,y,width,height}=await button.boundingBox();
      await page.mouse.click(x+width/2,y+height/2);
      expect(await page.evaluate(()=>scrollY)).toBe(0);
    };
    await expect(steps).toHaveCount(6);
    await expect(steps.nth(1)).toHaveAccessibleName(path==='/'?'Показати фото 2 з 6':'Show photo 2 of 6');
    await click(steps.nth(1));
    await expect(hero).toHaveAttribute('data-frame','8421');
    await click(hero.locator('.film-toggle'));
    await expect(hero).toHaveClass(/paused/);

    // Let the third photo finish decoding only after the fourth is on screen.
    await page.evaluate(()=>{
      const decode=HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode=function(){
        if(!this.src.includes('IMG_9680'))return decode.call(this);
        const ready=decode.call(this);
        return new Promise(resolve=>{window.finishThird=()=>ready.then(resolve);});
      };
    });
    await click(steps.nth(2));
    await click(steps.nth(3));
    await expect(hero).toHaveAttribute('data-frame','8423');
    await page.evaluate(()=>window.finishThird());
    await expect(hero.locator('.hero-film img')).toHaveCount(1);
    await expect(hero.locator('.show-frame img')).toHaveAttribute('src',/IMG_8423\.webp$/);
    await expect(steps.nth(3)).toHaveAttribute('aria-current','true');
    await expect(hero).toHaveClass(/paused/);
    for(const [index,id] of [[4,'classic'],[5,'1305']]){
      await click(steps.nth(index));
      await expect(hero).toHaveAttribute('data-frame',id);
    }

    await click(page.locator('.theme-switch'));
    await click(page.locator('#theme-options [data-mode=light]'));
    await expect(hero).toHaveAttribute('data-frame','cover');
    await expect(steps).toHaveCount(4);
    await expect(steps.first()).toHaveAttribute('aria-current','true');
    await expect(hero.locator('.hero-film img')).toHaveCount(0);
    await expect(controls).toBeVisible();
    await page.emulateMedia({reducedMotion:'reduce'});
    await expect(controls).toBeHidden();
    expect(await page.evaluate(()=>scrollY)).toBe(0);
  });
}
