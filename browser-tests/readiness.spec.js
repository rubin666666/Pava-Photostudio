const {test,expect}=require('@playwright/test');

test('gallery creates controls as needed and remembers a favourite beyond the first six',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  const grid=page.locator('#studio-gallery');
  await expect(grid.locator('.tile-heart')).toHaveCount(6);
  await grid.locator('.open-frame').first().click();
  await page.locator('.gallery-lightbox-prev').click();
  await page.locator('.save-photo').click();
  await page.locator('.gallery-lightbox-close').click();
  await page.locator('#load-more-gallery').click();
  const hearts=grid.locator('.tile-heart');
  await expect(hearts).toHaveCount(await grid.locator('.tile').count());
  await expect(hearts.last()).toHaveAttribute('aria-pressed','true');
  await page.locator('#collapse-gallery').click();
  await page.locator('#load-more-gallery').click();
  await expect(grid.locator('.tile-heart[aria-pressed=true]')).toHaveCount(1);
});

test('optional tools build once on demand, including a direct link',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/en#compare');
  await expect(page.locator('#compare-window')).toBeVisible();
  const controls=page.locator('.compare-controls select');
  await expect(controls).toHaveCount(2);
  await controls.first().selectOption('1');
  await page.keyboard.press('Escape');
  await expect(page.locator('#art-options button,#quiz-panel button,#plan-from option')).toHaveCount(0);
  await page.locator('[data-panel=compare]').click();
  await expect(controls).toHaveCount(2);
  await expect(controls.first()).toHaveValue('1');
  await expect(page.locator('.split-frame img').first()).toHaveAttribute('alt','Black backdrop');
});

test('privacy notice is readable in both languages',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:320,height:568});
  for(const path of ['/','/en']){
    await page.goto(path);
    await page.click('[data-panel=privacy]');
    const notice=page.locator('#privacy-window');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('Do Not Track');
    if(path==='/en')await expect(notice).not.toContainText(/[а-яіїє]/i);
    expect(await notice.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
    await notice.locator('[data-dismiss]').click();
    await expect(notice).not.toBeVisible();
  }
});

test('gallery releases frames after two complete viewing cycles',async({page},info)=>{
  test.skip(info.project.name!=='desktop','Chrome heap sampling');
  test.setTimeout(120000);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  const cdp=await page.context().newCDPSession(page);
  const sample=async()=>{
    await cdp.send('HeapProfiler.collectGarbage');
    const {usedSize}=await cdp.send('Runtime.getHeapUsage');
    const {nodes}=await cdp.send('Memory.getDOMCounters');
    return {heapKiB:Math.round(usedSize/1024),nodes};
  };
  const readings=[];
  for(let round=0;round<2;round++){
    await page.locator('.open-frame').first().click();
    await page.evaluate(async()=>{
      const count=document.querySelectorAll('#studio-gallery .tile').length;
      for(let i=0;i<count;i++){
        const img=document.querySelector('#gallery-lightbox-image');
        await img.decode();
        if(i+1<count)document.querySelector('.gallery-lightbox-next').click();
      }
    });
    await page.keyboard.press('Escape');
    await expect(page.locator('.gallery-lightbox')).not.toHaveClass(/is-open/);
    await expect(page.locator('#thumbs img, .viewer-frame img')).toHaveCount(0);
    readings.push(await sample());
  }
  console.log('After gallery cycles',readings);
  expect(readings[1].heapKiB-readings[0].heapKiB).toBeLessThan(4096);
});

test('all cover portraits load on ultrawide and 4K screens',async({page},info)=>{
  test.skip(info.project.name!=='desktop','Desktop widths');
  test.setTimeout(90000);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/');
  await page.locator('.film-toggle').click();
  for(const [width,height] of [[3440,1440],[3840,2160]]){
    await page.setViewportSize({width,height});
    for(let i=0;i<6;i++){
      const step=page.locator('.film-step').nth(i);
      await step.click();
      await expect(step).toHaveAttribute('aria-current','true');
      if(i)await expect.poll(()=>page.locator('.show-frame img').last().evaluate(img=>img.naturalWidth)).toBeGreaterThan(1000);
      await page.evaluate(()=>Promise.allSettled(document.querySelector('.hero').getAnimations({subtree:true})
        .filter(a=>a.playState==='running'&&a.effect.getTiming().iterations===1).map(a=>a.finished)));
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      if(process.env.PAVA_COVER_SHOTS)await page.screenshot({path:info.outputPath('cover-'+width+'-'+i+'.jpg'),quality:85});
    }
  }
});
