const {test,expect}=require('@playwright/test');

test('mobile cover uses compact fonts with the original text metrics',async({page,isMobile})=>{
  test.skip(!isMobile);
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const path of ['/','/en']){
    await page.goto(path);
    const report=await page.evaluate(async()=>{
      await document.fonts.ready;
      const urls=performance.getEntriesByType('resource')
        .map(entry=>new URL(entry.name).pathname).filter(url=>url.endsWith('.woff2'));
      const results=[];
      const context=document.createElement('canvas').getContext('2d');
      for(const [name,role,weight] of [['manrope','body',500],['cormorant-garamond','heading',600]]){
        const stack=getComputedStyle(document.documentElement).getPropertyValue('--font-'+role);
        const samples={latin:'Pava Photostudio',figures:'1 599',cyrillic:'Ґґ Єє Її Іі Фотостудія у Дніпрі'};
        for(const [key,sample] of Object.entries(samples)){
          const script=key==='cyrillic'?key:'latin';
          const file=name+'-'+script+'-wght-normal.woff2';
          const original=new FontFace('Original', 'url(/fonts/'+name+'/files/'+file+')',{weight:'300 700'});
          document.fonts.add(await original.load());
          const font=weight+' 36px '+stack;
          await document.fonts.load(font,sample);
          context.font=font;
          const actual=context.measureText(sample).width;
          context.font=weight+' 36px Original';
          results.push([name,key,actual,context.measureText(sample).width]);
          document.fonts.delete(original);
        }
      }
      return {urls,results};
    });
    expect(report.urls.filter(url=>url.startsWith('/fonts/'))).toEqual([]);
    expect(report.urls).toContain(path==='/'?'/type/cormorant-figures.woff2':'/type/cormorant-garamond-latin-wght-normal.woff2');
    for(const [name,key,width,original] of report.results){
      expect(Math.abs(width-original),path+' '+name+' '+key).toBeLessThan(1);
    }
  }
});
