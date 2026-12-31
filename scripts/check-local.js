// Exercise a disposable, loopback-only studio. Never read the live DB or owner key.
const {fork,execFile}=require('node:child_process');
const runFile=require('node:util').promisify(execFile);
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
  // Keep a second upload to verify the bytes, not just the row in SQLite.
  const response=await fetch(base+'/api/admin/media?kind=gallery&tone=white&genre=solo&caption=Test',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'image/webp'},
    body:await fs.readFile(path.join(root,'public/images/gallery/IMG_4103.webp'))
  });
  assert.equal(response.status,200);
  const portrait=(await response.json()).file;
  const bytes=await photoBytes(portrait);
  assert.ok(bytes.length>0);
  return {order,date,portrait,bytes};
}
async function photoBytes(file){
  const result=await fetch(base+'/media/'+file);
  assert.equal(result.status,200);
  return Buffer.from(await result.arrayBuffer());
}
async function verify({order,date,portrait,bytes}){
  const studio=await data('/api/studio');
  assert.deepEqual(studio.order,order);
  assert.equal(studio.reviews[0].text,'Тестовий відгук');
  assert.equal(studio.prices[0],1000);
  assert.deepEqual(studio.media.map(item=>item.file),[portrait]);
  assert.ok(bytes.equals(await photoBytes(portrait)),'stored portrait differs');
  assert.equal((await data('/api/booking/config')).packages[0].priceUah,1000);
  for(const [duration,last] of [[30,'20:30'],[60,'20:00'],[90,'19:30'],[120,'19:00']]){
    const result=await data('/api/booking/availability?date='+date+'&packageId='+duration);
    assert.deepEqual(result.slots,['19:00','19:30','20:00','20:30'].filter(time=>time<=last));
  }
}
async function loadTest(date){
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
  const source=path.join(dir,'original'),target=path.join(dir,'restored');
  const snapshotTool=(script,folder,...args)=>runFile(process.execPath,[path.join(__dirname,script),...args],{
    env:{...process.env,DB_PATH:path.join(folder,'test.db'),BACKUP_DIR:path.join(dir,'copies'),BACKUP_KEEP:'1'}
  });
  let browser;
  try{
    await fs.mkdir(source);
    await start(source);
    browser=await chromium.launch({channel:'chrome'});
    const edited=await owner(browser);
    // Crash only this disposable server, without running its shutdown hook.
    const exited=once(instance,'exit');
    instance.kill('SIGKILL');
    await exited;
    instance=null;
    await start(source);
    await verify(edited);
    console.log('Restart: portrait, order, prices, review and all four schedules OK');
    const {stdout}=await snapshotTool('backup.js',source);
    await stop();
    await snapshotTool('restore.js',target,stdout.trim());
    await start(target);
    await verify(edited);
    console.log('Restored studio: same data and identical portrait OK');
    await loadTest(edited.date);
  }finally{
    await browser?.close();
    await stop();
    await fs.rm(dir,{recursive:true,force:true,maxRetries:3});
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
