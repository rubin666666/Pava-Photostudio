const {test,expect}=require('@playwright/test');
test.use({serviceWorkers:'block',reducedMotion:'reduce'});

// Emulate restrictions of embedded browsers. Telegram handoffs stay local.
test('in-app gallery to booking and gift without storage, sharing or clipboard',async({page,isMobile,browserName})=>{
  test.skip(!isMobile);
  const errors=[],links=[];
  const agent=await page.evaluate(()=>navigator.userAgent);
  const suffix=browserName==='webkit'?' Telegram-iOS/11.0':' Instagram 360.0 Android';
  await page.setExtraHTTPHeaders({'User-Agent':agent+suffix});
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('https://t.me/**',route=>{
    links.push(new URL(route.request().url()).searchParams.get('text'));
    return route.fulfill({status:204});
  });
  await page.addInitScript(()=>{
    for(const key of ['localStorage','sessionStorage'])
      Object.defineProperty(window,key,{get(){throw new DOMException('Unavailable','SecurityError');}});
    for(const key of ['clipboard','share'])Object.defineProperty(navigator,key,{value:undefined});
    Object.defineProperty(AbortSignal,'timeout',{value:undefined});
    Object.defineProperty(Intl.DateTimeFormat.prototype,'formatRange',{value:undefined});
  });
  const english=browserName==='webkit';
  await page.goto((english?'/en':'/')+'?photo=IMG_9679.webp');
  await expect.poll(()=>page.locator('#gallery-lightbox-image').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
  await page.click('#book-photo');
  await page.selectOption('#booking-package','60');
  await page.locator('.times button:visible:enabled').first().click();
  await page.getByRole('button',{name:/Далі: деталі|Next: details/}).click();
  await page.click('#copy-session');
  const selection=field=>field.value.slice(field.selectionStart,field.selectionEnd);
  const draft=await page.locator('#session-message').evaluate(selection);
  expect(draft).toContain('?photo=IMG_9679.webp');
  await page.click('#booking-submit');
  await expect.poll(()=>links).toEqual([draft]);
  await page.click('#close-booking-modal');
  await page.click('#pricing [data-panel=gift]');
  await page.fill('#gift-name','Eva');
  await page.click('#copy-gift');
  const gift=await page.locator('#gift-text').evaluate(selection);
  expect(gift).toContain('Eva');
  expect(gift).toBe(new URL(await page.getAttribute('#gift-order','href')).searchParams.get('text'));
  expect(errors).toEqual([]);
});

test('the open viewer recovers a failed photo when the network returns',async({page},info)=>{
  test.skip(info.project.name!=='android');
  let offline=true;
  await page.route('**/IMG_9679.*',route=>offline?route.abort():route.continue());
  await page.goto('/?photo=IMG_9679.webp');
  const retry=page.locator('.viewer-retry');
  await expect(retry).toBeVisible();
  offline=false;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(retry).toBeHidden();
  await expect.poll(()=>page.locator('#gallery-lightbox-image').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
});

test('mobile first screen defers portraits but keeps gallery navigation functional',async({page,isMobile})=>{
  test.skip(!isMobile);
  const shots=[];
  page.on('request',r=>{if(/\/photo\/\d+\/IMG_(?!420[89])/.test(r.url()))shots.push(r.url());});
  await page.setExtraHTTPHeaders({'Save-Data':'on'});
  await page.goto('/');
  await page.evaluate(()=>document.fonts.ready);
  await expect(page.locator('.intro-photo img').first()).toHaveAttribute('srcset',/\/photo\/320\/IMG_4208/);
  expect(shots).toEqual([]);
  await page.click('.hero-actions a[href="#gallery"]');
  await expect.poll(()=>page.locator('#studio-gallery .tile img').first().evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
  expect(shots.some(url=>url.includes('/photo/320/'))).toBe(true);
});

test('section edges, spacing and text at increased size',async({page},info)=>{
  test.skip(info.project.name!=='desktop');
  await page.goto('/');
  await page.evaluate(()=>document.fonts.ready);
  for(const width of [320,390,768,1024,1440,3840]){
    await page.setViewportSize({width,height:850});
    for(const size of [100,150]){
      await page.evaluate(size=>document.documentElement.style.fontSize=size+'%',size);
      const layout=await page.locator('.main-page>section').evaluateAll(nodes=>nodes.map(node=>{
        // The gallery background is full-bleed; its inner column aligns with other sections.
        const {left,right}=(node.querySelector('.gallery-content')||node).getBoundingClientRect();
        const title=node.querySelector('h2').getBoundingClientRect();
        const {paddingTop,paddingBottom}=getComputedStyle(node);
        return [node.id,Math.round(left),Math.round(right),Math.round(title.left),paddingTop,paddingBottom];
      }));
      const where=width+'px/'+size+'%';
      expect.soft(layout.every(row=>row.slice(1).join()===layout[0].slice(1).join()),where+JSON.stringify(layout)).toBe(true);
      expect.soft(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),where).toBeLessThanOrEqual(1);
    }
  }
});

test('large mobile text keeps prices, discounts and contacts inside the screen',async({page,isMobile})=>{
  test.skip(!isMobile);
  for(const path of ['/','/en']){
    await page.goto(path);
    await page.evaluate(()=>document.fonts.ready);
    // Measure sections below the fold as well, even when rendering is deferred.
    await page.addStyleTag({content:'.main-page > section,.footer{content-visibility:visible!important}'});
    for(const width of [320,393,440]){
      await page.setViewportSize({width,height:850});
      for(const size of [150,200]){
        const overflow=await page.evaluate(size=>{
          document.documentElement.style.fontSize=size+'%';
          const selectors=['.hero-title','.subtitle','.main-page h2','.price-item','.price-line',
            '.price-cta','.discount-item span','#services .links button','.footer-top',
            '.footer-socials a','.footer-cta','.footer-contacts-list li','.footer-contacts-list a'];
          return [...document.querySelectorAll(selectors.join(','))].filter(el=>{
            const {left,right}=el.getBoundingClientRect();
            return el.offsetWidth && (left < -1 || right > innerWidth+1 || el.scrollWidth>el.clientWidth+2);
          }).map(el=>el.textContent.trim().slice(0,36));
        },size);
        expect.soft(overflow,path+' '+width+'px at '+size+'%').toEqual([]);
      }
    }
  }
});

test('native gallery images are not hidden if the script fails',async({page},info)=>{
  test.skip(info.project.name!=='android');
  await page.route('**/gallery.js*',route=>route.abort());
  await page.goto('/');
  const tile=page.locator('#studio-gallery picture').first();
  await tile.scrollIntoViewIfNeeded();
  await expect(tile).toBeVisible();
  await expect.poll(()=>tile.locator('img').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
});
