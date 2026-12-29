const {test,expect}=require('@playwright/test');
const {AxeBuilder}=require('@axe-core/playwright');
test.use({serviceWorkers:'block',reducedMotion:'reduce'});

for(const [theme,path] of [['dark','/'],['light','/en']]){
  test('sheet layout and contrast: '+theme,async({page},info)=>{
    test.skip(info.project.name!=='desktop','One Chrome sweep includes all viewport sizes');
    test.setTimeout(120000);
    await page.addInitScript(theme=>localStorage.setItem('pava-public-theme',theme),theme);
    await page.goto(path);
    await page.evaluate(()=>document.fonts.ready);
    const ids=await page.locator('dialog.sheet').evaluateAll(dialogs=>dialogs.map(d=>d.id));
    const failures=[];
    async function checkBox(box,label){
      const result=await box.evaluate(el=>{
        const r=el.getBoundingClientRect();
        if(r.left < -1 || r.right>innerWidth+1 || r.top < -1 || r.bottom>innerHeight+1 ||
          el.scrollWidth>el.clientWidth+1)return [innerWidth,innerHeight,el.clientWidth,el.scrollWidth,r.top,r.bottom];
      });
      if(result)failures.push([label,...result]);
    }
    async function contrast(selector){
      const builder=new AxeBuilder({page}).withRules(['color-contrast']);
      if(selector)builder.include(selector);
      const {violations}=await builder.analyze();
      for(const v of violations)for(const n of v.nodes)failures.push([n.target.join(' '),n.failureSummary.slice(0,180)]);
    }
    await contrast();
    for(const [width,height] of [[320,568],[568,320],[390,844],[844,390],[768,1024],[1440,900]]){
      await page.setViewportSize({width,height});
      for(const id of ids){
        const sheet=page.locator('#'+id);
        await sheet.evaluate(d=>d.showModal());
        await checkBox(sheet,id);
        if(width===390)await contrast('#'+id);
        await sheet.evaluate(d=>d.close());
      }
    }
    await page.locator('.price-popular a').click();
    await page.locator('.week button').nth(1).click();
    const dialog=page.locator('#booking-modal .booking-modal-dialog');
    for(const step of [1,2]){
      if(step===2){
        await page.locator('.times button:visible:enabled').first().click();
        await page.getByRole('button',{name:/Next: details|Далі: деталі/}).click();
        await page.fill('#party-size','7');
      }
      for(const [width,height] of [[320,568],[568,320],[390,844],[844,390],[768,1024],[1440,900]]){
        await page.setViewportSize({width,height});
        await checkBox(dialog,'booking-'+step);
        if(width===390)await contrast('#booking-modal');
      }
    }
    await page.locator('#session-details [data-open-rules]').click();
    await page.setViewportSize({width:320,height:568});
    await checkBox(page.locator('.rules-modal-dialog'),'rules');
    expect(failures).toEqual([]);
  });
}
