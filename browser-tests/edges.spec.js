const {test,expect}=require('@playwright/test');
test('header outlines, backdrop cursor and footer alignment',async({page},info)=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await page.evaluate(()=>document.fonts.ready);
  for(const theme of ['dark','light']){
    await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
    if(info.project.name!=='desktop'){
      const outlines=await page.locator('.theme-switch,.nav-burger').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).border));
      expect(outlines[0]).toEqual(outlines[1]);
      continue;
    }
    await expect(page.locator('#services .open-tone').first()).toHaveCSS('cursor','pointer');
    for(const width of [1024,1440,2560]){
      await page.setViewportSize({width,height:900});
      await page.evaluate(()=>scrollTo(0,document.body.scrollHeight));
      const rects=await page.locator('.footer-top,.footer-contacts-bar,.footer-bottom').evaluateAll(nodes=>nodes.map(el=>{
        const {x,width}=el.getBoundingClientRect();
        return [x,width];
      }));
      expect(rects[1]).toEqual(rects[0]);
      expect(rects[2]).toEqual(rects[0]);
      const rows=await page.locator('.footer-contacts-list li').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().y));
      expect(rows[2]-rows[1]).toBeCloseTo(rows[1]-rows[0],0);
      await expect.poll(()=>page.evaluate(()=>{
        const top=document.querySelector('#to-top').getBoundingClientRect();
        const copy=document.querySelector('.footer-bottom p').getBoundingClientRect();
        return top.bottom<=copy.top||top.left>=copy.right;
      })).toBe(true);
    }
  }
});
