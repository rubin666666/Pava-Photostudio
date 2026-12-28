const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { before, after, test } = require('node:test');

const port = 31991;
const baseUrl = `http://127.0.0.1:${port}`;
const privateKey = 'test_private_key';
const adminToken = 'test_admin_token_123';
const dbPath = path.join(__dirname, '..', 'data', 'automated-test.db');
let server;
let orderId,secret;
const future=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);

async function request(route, options = {}) {
  const response = await fetch(`${baseUrl}${route}`, options);
  const contentType = response.headers.get('content-type') || '';
  const body = contentType.includes('json') ? await response.json() : await response.text();
  return { response, body };
}

before(async () => {
  fs.rmSync(dbPath, { force: true });
  fs.rmSync(`${dbPath}-wal`, { force: true });
  fs.rmSync(`${dbPath}-shm`, { force: true });
  server = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      PORT: String(port),
      DB_PATH: dbPath,
      PUBLIC_URL: baseUrl,
      LIQPAY_PUBLIC_KEY: 'test_public_key',
      LIQPAY_PRIVATE_KEY: privateKey,
      SMTP_URL: '',
      ADMIN_TOKEN: adminToken,
      NODE_ENV: 'test',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server start timeout')), 8000);
    server.stdout.on('data', (chunk) => {
      if (chunk.toString().includes('is running')) { clearTimeout(timer); resolve(); }
    });
    server.once('exit', (code) => reject(new Error(`Server exited with ${code}`)));
  });
});

after(async () => {
  if (server && !server.killed) server.kill('SIGTERM');
  await new Promise((resolve) => server?.once('exit', resolve) || resolve());
  for (const suffix of ['', '-wal', '-shm']) fs.rmSync(`${dbPath}${suffix}`, { force: true });
});

test('health endpoint and security headers are available', async () => {
  const { response, body } = await request('/health');
  assert.equal(response.status, 200);
  assert.equal(body.status, 'ok');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('x-powered-by'), null);
  assert.match(response.headers.get('content-security-policy'), /default-src 'self'/);
});

test('public, admin and error pages serve their required assets', async () => {
  for (const route of ['/', '/styles.css', '/legacy.css', '/admin.css', '/admin.js']) {
    assert.equal((await request(route)).response.status, 200, route);
  }
  const admin = await request('/admin');
  assert.equal(admin.response.status, 200);
  assert.match(admin.body, /Керування записами/);
  assert.equal((await request('/missing-page')).response.status, 404);
});

test('public API does not expose the old customer list', async () => {
  const { response } = await request('/api/bookings');
  assert.equal(response.status, 404);
});

test('invalid and past booking data is rejected', async () => {
  const { response } = await request('/api/booking/orders', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ packageId: '60', name: 'A', phone: '123', date: '2020-01-01', time: '10:00' }),
  });
  assert.equal(response.status, 400);
});

test('booking reserves its complete duration and prevents overlap', async () => {
  const first = await request('/api/booking/orders', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ packageId: '60', name: 'Test Client', phone: '+380501234567', date: future(10), time: '10:00' }),
  });
  assert.equal(first.response.status, 201);
  assert.equal(first.body.payment.mode, 'liqpay');
  orderId = first.body.order.publicId;
  secret = first.body.secret;

  const overlap = await request('/api/booking/orders', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ packageId: '30', name: 'Second Client', phone: '+380671234567', date: future(10), time: '10:30' }),
  });
  assert.equal(overlap.response.status, 409);
});

test('signed LiqPay callback is idempotent and confirms payment', async () => {
  const payload = { order_id: orderId, payment_id: 777, amount: 1599, status: 'sandbox' };
  const data = Buffer.from(JSON.stringify(payload)).toString('base64');
  const signature = crypto.createHash('sha1').update(`${privateKey}${data}${privateKey}`).digest('base64');
  const form = new URLSearchParams({ data, signature });
  const invalid=await request('/api/payments/liqpay/callback',{method:'POST',body:new URLSearchParams({data,signature:'invalid'})});
  assert.equal(invalid.response.status,400);
  for(const change of [{amount:1},{currency:'USD'},{status:'failure'}]){
    const sample=Buffer.from(JSON.stringify({...payload,...change})).toString('base64');
    const signed=crypto.createHash('sha1').update(privateKey+sample+privateKey).digest('base64');
    await request('/api/payments/liqpay/callback',{method:'POST',body:new URLSearchParams({data:sample,signature:signed})});
    assert.equal((await request('/api/booking/orders/'+orderId+'/status')).body.status,'pending_payment');
  }
  for (let index = 0; index < 2; index += 1) {
    const result = await request('/api/payments/liqpay/callback', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form,
    });
    assert.equal(result.response.status, 200);
  }
  const status = await request(`/api/booking/orders/${orderId}/status`);
  assert.equal(status.body.status, 'paid');
});

test('admin API requires a token and blocks availability', async () => {
  assert.equal((await request('/api/admin/bookings')).response.status, 401);
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` };
  const block = await request('/api/admin/blocks', {
    method: 'POST', headers,
    body: JSON.stringify({ date: future(11), start: '12:00', end: '13:00', reason: 'Test block' }),
  });
  assert.equal(block.response.status, 201);
  const availability = await request('/api/booking/availability?date='+future(11)+'&package=30');
  assert.equal(availability.body.slots.includes('12:00'), false);
  assert.equal(availability.body.slots.includes('12:30'), false);
  const body=JSON.stringify({packageId:'30',name:'Test',phone:'+380501234567',date:future(11),time:'12:00'});
  assert.equal((await request('/api/booking/orders',{method:'POST',headers,body})).response.status,409);
});

test('private management link and blocked move',async()=>{
  assert.equal((await request('/api/booking/manage',{headers:{authorization:'Bearer '+orderId}})).response.status,404);
  const headers={authorization:'Bearer '+secret,'content-type':'application/json'};
  const move=time=>request('/api/booking/manage',{method:'PATCH',headers,body:JSON.stringify({date:future(11),time})});
  assert.equal((await move('12:00')).response.status,409);
  assert.equal((await move('14:00')).response.status,204);
  assert.equal((await request('/api/booking/manage',{headers})).body.time,'14:00');
});

test('editable prices and one-use discount checked server side',async()=>{
  const headers={authorization:'Bearer '+adminToken,'content-type':'application/json'};
  const settings={prices:[1000,1599,1999,2299],discounts:[20,15,10],reviews:[{name:'A',text:'Review'}]};
  assert.equal((await request('/api/admin/studio',{method:'PUT',headers,body:JSON.stringify(settings)})).response.status,204);
  const {code}=(await request('/api/admin/vouchers',{method:'POST',headers,body:'{"category":0}'})).body;
  const order=time=>request('/api/booking/orders',{method:'POST',headers,body:JSON.stringify({code,packageId:'30',name:'Test',phone:'+380501234567',date:future(12),time})});
  assert.equal((await order('11:00')).body.order.priceUah,800);
  assert.equal((await order('12:00')).response.status,409);
  assert.equal((await request('/api/studio')).body.reviews[0].text,'Review');
});

test('public journal, responsive photos and install assets',async()=>{
  const sitemap=(await request('/sitemap.xml')).body;
  for(const route of ['/ideas','/ideas/family','/ideas/couple','/ideas/pets','/ideas/movement','/ideas/portrait','/en']){
    assert.ok(sitemap.includes(baseUrl+route+'</loc>'));
    const {body,response}=await request(route);
    assert.equal(response.status,200);
    assert.match(body,/<h1\b/);
  }
  const {body}=await request('/',{headers:{'Save-Data':'on'}});
  assert.match(body,/srcset="\/photo\/320\/IMG_4103.webp"/);
  for(const path of ['/photo/320/IMG_4103.webp','/icon/192.png','/icon/512.png']){
    const r=await fetch(baseUrl+path);
    assert.equal(r.status,200);
    const metadata=await require('sharp')(Buffer.from(await r.arrayBuffer())).metadata();
    assert.equal(metadata.width,Number(path.match(/\d+/)[0]));
  }
  assert.equal((await request('/photo/999/IMG_4103.webp')).response.status,404);
});

test('both languages use the same rules on the homepage and standalone page',async()=>{
  const plain=html=>html.split('class="rules-modal-content">')[1].split('</ul>').slice(0,4)
    .join(' ').replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();
  for (const prefix of ['','/en']) {
    const home=(await request(prefix||'/')).body;
    const rules=(await request(prefix+'/rules')).body;
    assert.equal(plain(home),plain(rules));
    assert.match(plain(rules),/149/);
    assert.equal((rules.match(/<h2>/g)||[]).length,5);
    assert.ok(rules.includes('href="'+prefix+'/#booking"')||rules.includes('href="'+prefix+'#booking"'));
    const missing=await request(prefix+'/not-found');
    assert.equal(missing.response.status,404);
    const offline=(await request(prefix+'/offline.html')).body;
    for(const html of [rules,missing.body,offline]){
      assert.ok(html.includes('lang="'+(prefix?'en':'uk')+'"'));
      if(prefix)assert.doesNotMatch(html.replace(/<[^>]*>/g,''),/[а-яіїє]/i);
    }
  }
});

test('compressed public pages keep distinct network variants',async()=>{
  for(const path of ['/','/en']){
    const {response,body}=await request(path,{headers:{'Accept-Encoding':'gzip',ECT:'3g'}});
    assert.equal(response.headers.get('content-encoding'),'gzip');
    const vary=response.headers.get('vary').toLowerCase().split(/,\s*/);
    for(const key of ['accept-encoding','ect','save-data'])assert.ok(vary.includes(key));
    assert.match(body,/data-hero data-saving/);
    const normal=await request(path,{headers:{'Accept-Encoding':'identity',ECT:'4g'}});
    assert.equal(normal.response.headers.get('content-encoding'),null);
    assert.doesNotMatch(normal.body,/data-hero data-saving/);
  }
});

test('gallery viewer files cover the entire collection and slow connections use the small opener',async()=>{
  const page=(await request('/',{headers:{ECT:'2g'}})).body;
  assert.match(page,/data-hero data-saving/);
  const photos=new Set([...page.matchAll(/<source srcset="\/photo\/320\/(IMG_[\d-]+)\.webp">/g)].map(m=>m[1]));
  assert.equal(photos.size,36);
  for(const id of photos){
    for(const ext of ['avif','webp']){
      const {width,height}=await require('sharp')(path.join(__dirname,'../public/images/viewer',id+'.'+ext)).metadata();
      assert.ok(width>0&&height>0,id);
    }
  }
});

test('all session lengths respect closing time; cancellation releases the slot',async()=>{
  const date=future(15);
  for(const [duration,last] of [[30,'20:30'],[60,'20:00'],[90,'19:30'],[120,'19:00']]){
    const {body}=await request('/api/booking/week?date='+date+'&package='+duration);
    assert.equal(body[0].slots.at(-1),last);
  }
  const slots=async()=> (await request('/api/booking/availability?date='+date+'&package=120')).body.slots;
  const {body,response}=await request('/api/booking/orders',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({date,time:'19:00',packageId:'120',name:'Test Client',phone:'+380501234567'})});
  assert.equal(response.status,201);
  assert.equal((await slots()).includes('19:00'),false);
  const cancelled=await request('/api/admin/bookings/'+body.order.publicId+'/status',{method:'PATCH',
    headers:{authorization:'Bearer '+adminToken,'content-type':'application/json'},body:JSON.stringify({status:'cancelled'})});
  assert.equal(cancelled.response.status,200);
  assert.ok((await slots()).includes('19:00'));
});

test('every indexed page has a title, localized metadata and symmetric language links',async()=>{
  const sitemap=(await request('/sitemap.xml')).body;
  const urls=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  assert.ok(urls.includes(baseUrl+'/en/rules'));
  const titles=new Set();
  for(const url of urls){
    const path=new URL(url).pathname;
    const en=path==='/en'||path.startsWith('/en/');
    const ukPath=en?path.slice(3)||'/':path;
    const {body,response}=await request(path);
    assert.equal(response.status,200,path);
    const head=body.split('</head>')[0];
    const title=head.match(/<title>([^<]+)<\/title>/)?.[1];
    assert.ok(title&&!titles.has(title),path+' title');
    titles.add(title);
    assert.ok(head.includes('rel="canonical" href="'+url+'"'),path);
    assert.ok(head.includes('property="og:url" content="'+url+'"'),path);
    assert.match(head,/name="description" content="[^"]+"/,path);
    if(en)assert.doesNotMatch(head.match(/name="description" content="([^"]+)"/)[1],/[а-яіїє]/i,path);
    for(const [lang,route] of Object.entries({uk:ukPath,en:'/en'+(ukPath==='/'?'':ukPath),'x-default':ukPath})){
      assert.ok(urls.includes(baseUrl+route),route);
      assert.ok(head.includes('hreflang="'+lang+'" href="'+baseUrl+route+'"'),path+' '+lang);
    }
  }
});

test('canonical URLs, sitemap discovery and share images',async()=>{
  assert.ok((await request('/robots.txt')).body.includes('Sitemap: '+baseUrl+'/sitemap.xml'));
  for(const route of ['/','/?photo=IMG_0485.webp','/ideas','/ideas/couple','/en']){
    const {body}=await request(route);
    assert.ok(body.includes('rel="canonical" href="'+baseUrl+route.split('?')[0]+'"'));
    assert.ok(body.includes('property="og:url" content="'+baseUrl+route+'"'));
    const url=body.match(/property="og:image" content="([^"]+)"/)[1];
    assert.equal(new URL(url).origin,baseUrl);
    const image=await fetch(url);
    assert.equal(image.headers.get('content-type'),'image/jpeg');
    const {width,height}=await require('sharp')(Buffer.from(await image.arrayBuffer())).metadata();
    assert.deepEqual([width,height],[1200,630]);
  }
});

test('only authorized changes are logged; public counters accept fixed categories',async()=>{
  const headers={authorization:'Bearer '+adminToken,'content-type':'application/json'};
  const path='/api/admin/announcement';
  assert.equal((await request(path,{method:'PUT'})).response.status,401);
  assert.equal((await request('/api/admin/activity')).response.status,401);
  assert.equal((await request('/api/public-event/unknown',{method:'POST'})).response.status,400);
  await request('/api/public-event/quiz',{method:'POST'});
  for(const [date,expected] of [[future(3),'Hello'],['2020-01-01',undefined]]){
    const result=await request(path,{method:'PUT',headers,body:JSON.stringify({message:'Hello',until:date})});
    assert.equal(result.response.status,204);
    assert.equal((await request('/api/studio')).body.announcement,expected);
  }
  const {body}=await request('/api/admin/activity',{headers});
  assert.equal(body.counts[0].total,1);
  assert.equal(body.history.filter(item=>item.action.includes('Оголошення')).length,2);
});
