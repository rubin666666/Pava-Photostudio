const {test,expect}=require('@playwright/test');
test('gallery, calendar, menu, rotation and enlarged text',async({page})=>{
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto('/');
  await page.evaluate(()=>document.fonts.ready);
  await expect(page.locator('#matches')).toContainText('36');
  await page.click('[data-panel=filters]');
  await page.getByRole('button',{name:'З тваринами',exact:true}).click();
  await expect(page.locator('#studio-gallery .tile:visible')).toHaveCount(1);
  await page.getByRole('button',{name:'Усі зйомки',exact:true}).click();
  await page.keyboard.press('Escape');
  await page.locator('#studio-gallery .tile').first().click();
  await page.locator('.gallery-lightbox-prev').click();
  await expect(page.locator('#gallery-lightbox-count')).toHaveText('36 / 36');
  await page.locator('#book-photo').click();
  await page.selectOption('#booking-package','60');
  await page.locator('.times button').first().click();
  await page.getByText('Далі: деталі').click();
  await expect(page.locator('#session-message')).toHaveValue(/\?photo=IMG_.*webp/);
  await expect(page.locator('#session-message')).toHaveValue(/\(Дніпро\)/);
  await page.locator('#booking-modal [data-open-rules]').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#booking-modal')).toHaveClass(/is-open/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#booking-modal')).toHaveAttribute('aria-hidden','true');
  await page.evaluate(()=>document.documentElement.style.fontSize='125%');
  for(const [width,height] of [[320,640],[844,390],[901,720],[1400,900]]){
    await page.setViewportSize({width,height});
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    if(width<900){
      await page.click('.nav-burger');
      await page.keyboard.press('Escape');
      await expect(page.locator('.nav-burger')).toBeFocused();
    }
  }
  expect(errors).toEqual([]);
});
test('slow studio API and delayed pictures',async({page})=>{
  await page.route('**/api/studio',async route=>{await new Promise(r=>setTimeout(r,1500));await route.continue();});
  await page.route('**/images/**',async route=>{await new Promise(r=>setTimeout(r,500));await route.continue();});
  await page.goto('/',{waitUntil:'domcontentloaded'});
  await page.locator('.price-popular a').click();
  await expect(page.locator('.times button').first()).toBeVisible();
  await expect(page.locator('.reviews-dot').first()).toBeAttached();
});

test('favorites survive reload, filmstrip, comparison and plan recommendation',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  const photos=page.locator('#studio-gallery .tile:visible');
  const favorites=page.getByRole('button',{name:'♡ Обране'});
  await photos.first().click();
  await page.locator('.save-photo').click();
  await page.reload();
  await favorites.click();
  await expect(photos).toHaveCount(1);
  await photos.first().click();
  await page.locator('.save-photo').click();
  await page.keyboard.press('Escape');
  await expect(photos).toHaveCount(0);
  await favorites.click();
  await page.click('[data-panel=layouts]');
  await page.getByRole('button',{name:'Фотоплівка'}).click();
  await expect(photos).toHaveCount(36);
  await page.click('[data-panel=compare]');
  await page.getByLabel('Лівий фон').selectOption('1');
  await expect(page.locator('.split-frame img').first()).toHaveAttribute('alt','Чорний фон');
  await page.locator('.split-frame input').press('ArrowRight');
  await expect(page.locator('.split-frame input')).toHaveValue('51');
  await page.keyboard.press('Escape');
  await page.click('[data-panel=plans]');
  await page.locator('.plan-options button').nth(2).click();
  await page.locator('.plan-result button').click();
  await expect(page.locator('#booking-package')).toHaveValue('90');
});

test('studio preferences, gift preview and minimalist gallery',async({page})=>{
  await page.goto('/');
  await page.click('[data-panel=atelier]');
  await page.locator('#art-options button').filter({hasText:'Червоний'}).click();
  await page.locator('#art-options button').filter({hasText:'Бічне'}).click();
  await page.locator('#art-options button').filter({hasText:'Чорно-білий'}).click();
  await page.click('#art-book');
  await expect(page.locator('#booking-modal')).toHaveClass(/is-open/);
  await expect(page.locator('[name=notes]')).toHaveValue(/бічне.*чорно-білий/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#booking-modal')).not.toHaveClass(/is-open/);
  await page.click('#pricing [data-panel=gift]');
  await page.fill('#gift-name','Марія');
  await page.selectOption('#gift-time','90 хв');
  await expect(page.locator('.envelope')).toHaveAttribute('aria-expanded','true');
  expect(new URL(await page.getAttribute('#gift-order','href')).searchParams.get('text')).toContain('Тривалість: 90 хв\nОтримувач: Марія');
  await page.keyboard.press('Escape');
  await page.click('[data-panel=layouts]');
  await page.getByRole('button',{name:'Мозаїка'}).click();
  await page.click('[data-panel=filters]');
  await page.getByRole('button',{name:'Чорно-білі',exact:true}).click();
  await expect(page.locator('#matches')).toContainText('12');
  await page.keyboard.press('Escape');
  await page.locator('#studio-gallery .tile:visible').first().click();
  await page.click('.clean-view');
  await expect(page.locator('.viewer-tools')).toBeHidden();
  await page.click('.gallery-lightbox-close');
});

test('dashboard, theme and gallery order',async({page})=>{
  await page.goto('/admin');
  await page.fill('#admin-token','test-only');
  await page.click('#admin-connect');
  await expect(page.locator('#schedule-grid button')).toHaveCount(24);
  await page.click('#theme');
  await expect(page.locator('body')).toHaveClass(/light/);
  await page.getByText('Порядок фото галереї',{exact:true}).click();
  await expect(page.locator('#photo-sort img')).toHaveCount(36);
  const original=await page.locator('#photo-sort div').evaluateAll(items=>items.map(i=>i.dataset.file));
  await page.locator('#photo-sort button').nth(1).click();
  await page.click('#save-order');
  await expect(page.locator('#editor-status')).toHaveText('Готово');
  try{
    await page.goto('/');
    await expect(page.locator('#studio-gallery img').first()).toHaveAttribute('src','images/gallery/'+original[1]);
  }finally{
    await page.request.put('/api/admin/gallery-order',{headers:{Authorization:'Bearer test-only'},data:{order:original}});
  }
});
