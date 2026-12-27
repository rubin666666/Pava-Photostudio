// Local smoke test: no real bookings, external requests or production database.
const { chromium, webkit, firefox } = require('playwright');
const assert = require('node:assert/strict');
const port = 31173;
const baseURL = 'http://127.0.0.1:' + port;
Object.assign(process.env, {
  PORT:String(port), PUBLIC_URL:baseURL, DB_PATH:':memory:', ADMIN_TOKEN:'test-only',
  NODE_ENV:'test', SMTP_URL:'', LIQPAY_PRIVATE_KEY:'', LIQPAY_PUBLIC_KEY:''
});
const {server,db} = require('../server');
const browsers = {
  chrome:()=>chromium.launch({channel:'chrome'}),
  edge:()=>chromium.launch({channel:'msedge'}),
  firefox:()=>firefox.launch(),
  webkit:()=>webkit.launch()
};
const errors = [];
// Use browser timings on the local server, not a simulated PageSpeed score.
async function reportLoad(page,theme,width){
  await page.waitForLoadState('load');
  await page.waitForFunction(()=>performance.getEntriesByName('first-contentful-paint').length>0);
  const metrics=await page.evaluate(()=>{
    const [nav]=performance.getEntriesByType('navigation');
    const entries=performance.getEntriesByType('resource').filter(entry=>entry.responseEnd<=nav.loadEventEnd);
    const hero=entries.filter(entry=>entry.name.includes('/images/main/hero-'));
    return {
      fcp:Math.round(performance.getEntriesByName('first-contentful-paint')[0].startTime),
      load:Math.round(nav.loadEventEnd),
      kib:Math.round(entries.reduce((sum,entry)=>sum+entry.transferSize,nav.transferSize)/1024),
      requests:entries.length+1,
      hero:hero.map(entry=>entry.name.split('/').pop())
    };
  });
  console.log('Local homepage',width+'px',theme,'FCP',metrics.fcp+'ms','load',metrics.load+'ms',
    metrics.kib+' KiB',metrics.requests+' requests');
  // Guard against downloading both large and small versions on first load.
  assert.deepEqual(metrics.hero,['hero-'+(theme==='light'?'light-':'')+(width<=760?'mobile':'wide')+'.webp']);
}
async function check(browser,name,theme,paths) {
  const width = theme==='light' ? 390 : 1440;
  const page=await browser.newPage({baseURL,viewport:{width,height:880},reducedMotion:'reduce',serviceWorkers:'block'});
  page.setDefaultTimeout(15000);
  await page.addInitScript(value=>{
    localStorage.setItem('pava-public-theme',value);
    localStorage.setItem('pava-theme',value);
  },theme);
  const report=msg=>errors.push([name,theme,page.url(),msg]);
  page.on('pageerror',e=>report(e.message));
  page.on('response',res=>{
    if(res.status()>=400&&res.request().resourceType()!=='document') report(res.status()+' '+res.url());
  });
  await page.route('**/*',route=>route.request().url().startsWith(baseURL+'/') ? route.continue() : route.abort());
  for (const url of paths) {
    try{
      const response=await page.goto(url,{waitUntil:'domcontentloaded'});
      assert.equal(response.status(),url.endsWith('not-found')?404:200);
      await page.evaluate(()=>document.fonts.ready);
      if(name==='chrome'&&url==='/')await reportLoad(page,theme,width);
      const state=await page.evaluate(()=>({
        theme:location.pathname==='/admin'?(document.body.classList.contains('light')?'light':'dark'):document.documentElement.dataset.theme,
        overflow:document.documentElement.scrollWidth-innerWidth,
        lang:document.documentElement.lang,
        headings:document.querySelectorAll('h1').length,
        untranslated:document.body.innerText.match(/.{0,16}[а-яіїє].{0,24}/i)?.[0]
      }));
      assert.equal(state.theme,theme);
      assert.ok(state.overflow<=1,'overflow: '+state.overflow);
      assert.equal(state.headings,1,'main heading');
      assert.equal(state.lang,url.startsWith('/en')?'en':'uk');
      if(state.lang==='en')assert.equal(state.untranslated,undefined);
    }catch(e){report(e.message);}
  }
  await page.close();
  console.log(name,theme,paths.length,'pages');
}
async function run(){
  const sitemap=await (await fetch(baseURL+'/sitemap.xml')).text();
  const paths=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>new URL(m[1]).pathname);
  assert.ok(paths.includes('/en/rules')&&paths.includes('/ideas'));
  paths.push('/not-found','/en/not-found','/offline.html','/en/offline.html','/admin');
  const names=process.argv.slice(2);
  for(const name of names.length?names:Object.keys(browsers)){
    let browser;
    try{
      browser=await browsers[name]();
      console.log(name,browser.version());
      for(const theme of ['dark','light'])await check(browser,name,theme,paths);
    }catch(e){errors.push([name,e.message]);}
    finally{await browser?.close();}
  }
  if(errors.length){console.error(errors);process.exitCode=1;}
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{
  server.closeAllConnections();
  server.close(()=>db.close());
});
