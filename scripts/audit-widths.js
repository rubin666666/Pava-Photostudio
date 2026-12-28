// Run with node scripts/audit-widths.js. One real layout per CSS pixel,
// reusing the loaded page instead of downloading its assets 3,521 times.
const { chromium } = require('playwright');
const port = 31175;
const baseURL = 'http://127.0.0.1:' + port;
Object.assign(process.env, {
  PORT:String(port), PUBLIC_URL:baseURL, DB_PATH:':memory:', ADMIN_TOKEN:'test-only',
  NODE_ENV:'test', SMTP_URL:'', LIQPAY_PRIVATE_KEY:'', LIQPAY_PUBLIC_KEY:''
});
const {server,db} = require('../server');

const samples = [
  [320,568],[360,740],[390,844],[430,932],[568,320],[667,375],[740,360],
  [844,390],[932,430],[768,1024],[1024,768],[1280,720],[1440,900],[1920,1080],
  [2560,1440],[3840,2160]
];

async function check(page, path, sizes) {
  const frame = page.frame({name:'site'});
  const response = await frame.goto(path);
  if(!response.ok())throw Error(path+' returned '+response.status());
  await frame.evaluate(()=>document.fonts.ready);
  const failures = await page.evaluate(async ({sizes,home})=>{
    const site = document.querySelector('iframe');
    const win = site.contentWindow;
    const doc = site.contentDocument;
    const buttons = home ? ['.hero-actions [data-open-booking]','.hero-actions [href="#gallery"]',
      '.theme-switch','.language-switch','#pricing [data-panel=gift]','.footer-cta'] : [];
    const checks = buttons.map(selector=>[selector,doc.querySelector(selector)]);
    const menu = doc.querySelector('.nav-burger');
    const booking = doc.querySelector('#site-menu [data-open-booking]');
    const failures = {};
    for(const [i,[width,height]] of sizes.entries()){
      // Yield between batches to avoid starving the browser on a long scan.
      if(i%40===0)await new Promise(resolve=>requestAnimationFrame(resolve));
      site.width=width;
      site.height=height;
      const fail=message=>{
        const entry=failures[message]??={first:[width,height],count:0};
        entry.last=[width,height];
        entry.count++;
      };
      if(site.clientWidth!==width || win.innerWidth!==width)throw Error('Frame resize failed: '+width);
      if(doc.documentElement.scrollWidth>width+1)fail('Horizontal overflow');
      function visible(el){
        if(!el || !el.checkVisibility({visibilityProperty:true,opacityProperty:true}))return false;
        const r=el.getBoundingClientRect();
        return r.width>=24 && r.height>=24 && r.left>=-1 && r.right<=width+1;
      }
      for(const [selector,el] of checks){
        if(!visible(el))fail('Hidden or out of bounds: '+selector);
        else if(el.scrollWidth>el.clientWidth+1)fail('Clipped content: '+selector);
      }
      if(home && !visible(menu) && !visible(booking))fail('No visible menu or booking link');
    }
    return failures;
  },{sizes,home:path==='/'||path==='/en'});
  console.log(path,sizes.length,'viewports');
  if(Object.keys(failures).length){
    console.error(JSON.stringify(failures));
    process.exitCode=1;
  }
}

async function run(){
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage({baseURL,viewport:{width:1280,height:800},
      reducedMotion:'reduce',serviceWorkers:'block'});
    page.on('pageerror',error=>{console.error(error.message);process.exitCode=1;});
    await page.route('**/*',route=>{
      const url=route.request().url();
      if(url===baseURL+'/width-audit')return route.fulfill({contentType:'text/html',
        body:'<!doctype html><iframe name="site" width="320" height="568" style="border:0"></iframe>'});
      return url.startsWith(baseURL+'/')?route.continue():route.abort();
    });
    await page.goto('/width-audit');
    const sweep=Array.from({length:3840-320+1},(_,i)=>{
      const width=i+320;
      return [width,width<900 ? 915 : Math.max(768,Math.round(width*9/16))];
    });
    await check(page,'/',sweep.concat(samples));
    for(const path of ['/en','/ideas','/en/ideas','/ideas/couple','/en/ideas/couple','/rules','/en/rules']){
      await check(page,path,samples);
    }
  }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{
  server.closeAllConnections();
  server.close(()=>db.close());
});
