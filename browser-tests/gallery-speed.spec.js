const {test,expect}=require('@playwright/test');
test.use({serviceWorkers:'block'});

// Pin the network baseline: Chrome's estimate can change during parallel tests.
test.beforeEach(async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'connection',{value:{effectiveType:'4g',saveData:false}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
  });
});

for(const slow of [false,true]){
test((slow?'3G: ':'')+'rapid gallery navigation starts immediately and ignores stale responses',async({page})=>{
  if(slow)await page.setExtraHTTPHeaders({ECT:'3g'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  let release;
  const hold=new Promise(resolve=>{release=resolve;});
  await page.route(slow?'**/photo/640/IMG_0243.*':'**/images/viewer/IMG_0243.*',async route=>{
    await hold;
    await route.continue().catch(()=>{});
  });
  await page.goto('/');
  const frames=page.locator('#studio-gallery .open-frame:visible');
  await frames.first().scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelector('#studio-gallery .tile:nth-child(2) img').naturalWidth);
  await frames.first().click();
  const picture=page.locator('#gallery-lightbox-image');
  await expect.poll(()=>picture.evaluate(img=>img.naturalWidth)).toBeGreaterThan(slow?0:1200);
  if(slow)await expect(picture).toHaveAttribute('src',/photo\/640\//);
  const next=page.locator('.gallery-lightbox-next');
  try{
    const immediate=await next.evaluate(button=>{
      button.click();
      return document.querySelector('#gallery-lightbox-image').src;
    });
    expect(immediate).toContain('IMG_0243');
    await expect(page.locator('.viewer-placeholder')).toBeVisible();
    await next.evaluate(button=>{button.click();button.click();button.click();});
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('#gallery-lightbox-count')).toHaveText('4 / 40');
    const id=await frames.nth(3).evaluate(el=>el.parentElement.querySelector('img').src.split('/').pop().split('.')[0]);
    await expect.poll(()=>picture.evaluate(img=>img.naturalWidth>0?img.currentSrc:'')).toContain(id);
    release();
    await page.waitForLoadState('networkidle');
    expect(await picture.evaluate(img=>img.currentSrc)).toContain(id);
    await page.keyboard.press('Escape');
    await expect(page.locator('.gallery-lightbox')).not.toHaveClass(/is-open/);
    expect(errors).toEqual([]);
  }finally{release();}
});
}

test('gallery falls back from AVIF to WebP and lets visitors retry a failed frame',async({page})=>{
  let offline=true;
  await page.route('**/images/viewer/IMG_4103.avif',route=>route.abort());
  await page.route('**/images/viewer/IMG_0243.*',route=>offline?route.abort():route.continue());
  await page.route('**/images/gallery/IMG_0243.webp',route=>offline?route.abort():route.continue());
  await page.goto('/en?photo=IMG_4103.webp');
  const photo=page.locator('#gallery-lightbox-image');
  await expect.poll(()=>photo.evaluate(img=>img.naturalWidth?img.currentSrc:'')).toContain('viewer/IMG_4103.webp');
  await page.keyboard.press('ArrowRight');
  const retry=page.getByRole('button',{name:'Try loading again'});
  await expect(retry).toBeVisible();
  offline=false;
  await retry.click();
  await expect.poll(()=>photo.evaluate(img=>img.naturalWidth?img.currentSrc:'')).toContain('viewer/IMG_0243');
  await expect(retry).toBeHidden();
});

test('new portraits, wheel and pinch zoom, panning and reset',async({page},info)=>{
  await page.goto('/?photo=IMG_9679.webp');
  const image=page.locator('#gallery-lightbox-image');
  await expect.poll(()=>image.evaluate(i=>i.naturalWidth)).toBeGreaterThan(1200);
  const preview=page.locator('#gallery-lightbox-preview');
  const box=await image.boundingBox();
  const x=box.x+box.width/2,y=box.y+box.height/2;
  if(info.project.name==='desktop'){
    await page.mouse.move(x,y);
    await page.mouse.wheel(0,-500);
    await expect(preview).toHaveClass(/zoomed/);
    await page.mouse.down();
    await page.mouse.move(x+50,y);
    await page.mouse.up();
  }else{
    await preview.evaluate((el,{x,y})=>{
      const send=(type,points)=>{
        const event=new Event(type,{bubbles:true,cancelable:true});
        event.touches=points.map(dx=>({clientX:x+dx,clientY:y}));
        el.dispatchEvent(event);
      };
      send('touchstart',[-20,20]);
      send('touchmove',[-100,100]);
      send('touchend',[100]);
      send('touchmove',[150]);
      send('touchend',[]);
    },{x,y});
  }
  const enlarged=await image.boundingBox();
  expect(enlarged.width).toBeGreaterThan(box.width*4);
  expect(enlarged.x+enlarged.width/2).toBeCloseTo(x+50,0);
  for(const id of ['8421','9680','8423']){
    await page.keyboard.press('ArrowRight');
    await expect.poll(()=>image.evaluate(i=>i.naturalWidth?i.currentSrc:'')).toContain('IMG_'+id);
    await expect(preview).not.toHaveClass(/zoomed/);
  }
});

test('touch follows the finger, snaps back and distinguishes a swipe from a pull',async({page,isMobile})=>{
  test.skip(!isMobile,'Touch viewer only');
  await page.goto('/?photo=IMG_4103.webp');
  const preview=page.locator('#gallery-lightbox-preview');
  const count=page.locator('#gallery-lightbox-count');
  await expect(preview).not.toHaveAttribute('aria-busy','true');
  const swipe=(dx,dy)=>preview.evaluate((el,{dx,dy})=>{
    const send=(type,x,y)=>{
      const point={clientX:x,clientY:y};
      el.dispatchEvent(Object.assign(new Event(type,{bubbles:true,cancelable:true}),{
        touches:type==='touchend'?[]:[point],changedTouches:[point]
      }));
    };
    send('touchstart',170,200);
    send('touchmove',170+dx,200+dy);
    const offset=el.style.translate;
    send('touchend',170+dx,200+dy);
    return offset;
  },{dx,dy});
  expect(parseFloat(await swipe(-28,0))).toBeLessThan(0);
  await expect(count).toHaveText('1 / 40');
  await expect(preview).toHaveCSS('translate','none');
  expect(parseFloat(await swipe(-105,12))).toBeLessThan(0);
  await expect(count).toHaveText('2 / 40');
  await page.emulateMedia({reducedMotion:'reduce'});
  expect(await swipe(100,0)).toBe('');
  await expect(count).toHaveText('1 / 40');
  await swipe(3,150);
  await expect(page.locator('.gallery-lightbox')).not.toHaveClass(/is-open/);
});

test('3G limits the cover and avoids speculative gallery downloads',async({page})=>{
  await page.setExtraHTTPHeaders({ECT:'3g'});
  const requests=[];
  page.on('request',r=>requests.push(r.url()));
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/light-effects/);
  await page.locator('.open-frame').first().click();
  await page.keyboard.press('ArrowRight');
  const image=page.locator('#gallery-lightbox-image');
  await expect.poll(()=>image.evaluate(i=>i.naturalWidth?i.currentSrc:'')).toContain('/photo/640/IMG_0243');
  expect(requests.filter(url=>/\/images\/viewer\/|\/thumb\/|hero-(?:9679-)?(?:wide|hd)/.test(url))).toEqual([]);
});
