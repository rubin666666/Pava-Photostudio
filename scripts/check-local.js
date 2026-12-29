// Exercise a disposable, loopback-only studio. Never read the live DB or owner key.
const {fork}=require('node:child_process');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {once}=require('node:events');
const assert=require('node:assert/strict');
const {chromium,devices}=require('playwright');
const root=path.resolve(__dirname,'..');
const token=require('node:crypto').randomUUID();
let instance,base;
async function start(dir){
  instance=fork(path.join(root,'server.js'),[],{env:{
    ...process.env,PORT:'0',PAVA_HOST:'127.0.0.1',DB_PATH:path.join(dir,'test.db'),
    PUBLIC_URL:'',ADMIN_TOKEN:token,NODE_ENV:'test',TRUST_PROXY:'0',GOOGLE_SITE_VERIFICATION:''
  }});
  const [port]=await Promise.race([once(instance,'message'),once(instance,'exit').then(()=>{throw Error('Server stopped');})]);
  base='http://127.0.0.1:'+port;
}
async function stop(){
  if(!instance||instance.exitCode!==null)return;
  const done=once(instance,'exit');
  instance.disconnect();
  await done;
}
async function data(route){
  const res=await fetch(base+route,{signal:AbortSignal.timeout(10000)});
  assert.equal(res.status,200,route);
  return res.json();
}
async function owner(browser){
  const page=await browser.newPage({...devices['Pixel 7'],viewport:{width:390,height:844},reducedMotion:'reduce'});
  page.setDefaultTimeout(10000);
  await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
  const shot=async(selector,name)=>{
    if(!process.argv.includes('--guide'))return;
    const panel=page.locator(selector);
    await panel.screenshot({path:path.join(root,'docs','owner-images',name+'.png'),scale:'css',animations:'disabled',style:'.notice{visibility:hidden}'});
  };
  await page.goto(base+'/admin');
  await page.fill('#admin-token',token);
  await page.click('#admin-connect');
  await page.waitForSelector('#schedule-grid button');
  await page.evaluate(()=>document.fonts.ready);
  const today=(await data('/api/booking/config')).today;
  const date=new Date(Date.parse(today)+86400000).toISOString().slice(0,10);
  await page.fill('#schedule-date',date);
  await page.locator('#schedule-date').blur();
  await page.waitForFunction(()=>!document.querySelector('#schedule-date').disabled);
  for(const time of ['19:00','19:30','20:00','20:30'])await page.click('#schedule-grid [data-time="'+time+'"]');
  await page.click('#schedule-save');
  await page.waitForSelector('#schedule-status:text("Розклад збережено")');
  await shot('#schedule','schedule');
  const open=async id=>page.locator('details:has(#'+id+') summary').click();
  await open('editor');
  await shot('#amounts','prices');
  await page.locator('#amounts input').first().fill('1000');
  await page.locator('#quotes textarea').first().fill('Тестовий відгук');
  await page.click('#editor button:not([type=button])');
  await page.waitForSelector('#undo-edit');
  assert.equal((await data('/api/booking/config')).packages[0].priceUah,1000);
  await open('upload');
  await page.fill('#upload [name=caption]','Портрет на білому фоні');
  await shot('#upload','upload');
  await page.setInputFiles('#file',path.join(root,'public/images/gallery/IMG_4103.webp'));
  await page.click('#upload button');
  await page.waitForSelector('#media-list button');
  const [{file}]=(await data('/api/studio')).media;
  assert.ok(file);
  await page.click('#media-list button');
  await page.click('.studio-dialog [value=ok]');
  await page.waitForSelector('#media-list button',{state:'detached'});
  assert.equal((await fetch(base+'/media/'+file)).status,404);
  await open('photo-sort');
  await page.locator('#photo-sort button').nth(1).click();
  const order=await page.locator('#photo-sort div').evaluateAll(nodes=>nodes.map(n=>n.dataset.file));
  const saved=page.waitForResponse(r=>r.url().endsWith('/gallery-order')&&r.status()===204);
  await page.click('#save-order');
  await saved;
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'mobile admin overflow');
  await page.close();
  return {order,date};
}
async function verify({order,date}){
  const studio=await data('/api/studio');
  assert.deepEqual(studio.order,order);
  assert.equal(studio.reviews[0].text,'Тестовий відгук');
  assert.equal(studio.prices[0],1000);
  assert.equal(studio.media.length,0);
  for(const [duration,last] of [[30,'20:30'],[60,'20:00'],[90,'19:30'],[120,'19:00']]){
    const result=await data('/api/booking/availability?date='+date+'&packageId='+duration);
    assert.equal(result.slots.at(-1),last);
  }
  console.log('Mobile edits, upload/removal, restart and four closing times OK');
  const routes=['/api/studio','/api/booking/config','/api/booking/week?date='+date+'&packageId=60','/api/booking/availability?date='+date+'&packageId=120','/health'];
  const times=[];
  await Promise.all(Array.from({length:10},async()=>{
    for(let i=0;i<15;i++){
      const start=performance.now();
      await data(routes[i%routes.length]);
      times.push(performance.now()-start);
    }
  }));
  console.log('150 local API requests, 10 concurrent, p95 (ms)',Math.round(times.sort((a,b)=>a-b)[142]));
}
async function run(){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pava-check-'));
  let browser;
  try{
    await start(dir);
    browser=await chromium.launch({channel:'chrome'});
    const edited=await owner(browser);
    await stop();
    await start(dir);
    await verify(edited);
  }finally{
    await browser?.close();
    await stop();
    await fs.rm(dir,{recursive:true,force:true,maxRetries:3});
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
