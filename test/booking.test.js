const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { before, after, test } = require('node:test');

const port = 31991;
const baseUrl = `http://127.0.0.1:${port}`;
const adminToken = 'test_admin_token_123';
const dbPath = path.join(__dirname, '..', 'data', 'automated-test.db');
let server;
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
      GOOGLE_SITE_VERIFICATION: 'test-verification-code',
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
  assert.match(admin.body, /Розклад студії/);
  assert.equal((await request('/missing-page')).response.status, 404);
});

test('public API does not expose the old customer list', async () => {
  const { response } = await request('/api/bookings');
  assert.equal(response.status, 404);
});

test('owner publishes availability, public cannot reserve or override it',async()=>{
  const date=future(3);
  const url='/api/admin/schedule';
  const headers={authorization:'Bearer '+adminToken,'content-type':'application/json'};
  const read=async id=>(await request('/api/booking/availability?date='+date+'&packageId='+id)).body;
  assert.equal((await request(url+'?date='+date)).response.status,401);
  assert.deepEqual((await read(60)).slots,[]);
  const save=async body=>(await request(url,{method:'PUT',headers,body:JSON.stringify({date,revision:0,busy:[],...body})})).response.status;
  assert.equal(await save({free:['09:10']}),400);
  assert.equal(await save({free:['09:00'],busy:['09:00']}),400);
  assert.equal(await save({free:['09:00','09:30','10:30','20:30'],busy:['10:00']}),200);
  assert.equal(await save({free:[]}),409);
  assert.deepEqual(await read(60),{date,slots:['09:00'],busy:['09:30','10:00','10:30','20:30']});
  assert.deepEqual((await read(30)).slots,['09:00','09:30','10:30','20:30']);
  for(const id of [90,120])assert.deepEqual((await read(id)).slots,[]);
  assert.equal((await request('/api/booking/orders',{method:'POST'})).response.status,404);
  assert.equal((await request('/api/booking/week?date=2020-01-01&packageId=30')).response.status,400);
});

test('nearest time spans the full booking window and respects continuous duration',async()=>{
  const nearest=id=>request('/api/booking/nearest?packageId='+id);
  assert.equal((await nearest('45')).response.status,400);
  const {today,lastDate}=(await request('/api/booking/config')).body;
  assert.ok((await nearest(120)).body.days.every(day=>!day.slots.length));
  const headers={authorization:'Bearer '+adminToken,'content-type':'application/json'};
  const free=['11:30','12:00','12:30','13:00'];
  const result=await request('/api/admin/schedule',{method:'PUT',headers,
    body:JSON.stringify({date:lastDate,revision:0,free,busy:[]})});
  assert.equal(result.response.status,200);
  const {body}=await nearest(120);
  assert.equal(body.today,today);
  assert.equal(body.lastDate,lastDate);
  assert.deepEqual(body.days.filter(day=>day.slots.length),[
    {date:lastDate,slots:['11:30'],busy:['12:00','12:30','13:00']}
  ]);
  assert.equal(body.days.length,7);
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
    for(const id of [4208,4209]){
      assert.ok(body.includes('srcset="/photo/320/IMG_'+id+'.webp"'));
    }
    const normal=await request(path,{headers:{'Accept-Encoding':'identity',ECT:'4g'}});
    assert.equal(normal.response.headers.get('content-encoding'),null);
    assert.doesNotMatch(normal.body,/data-hero data-saving/);
  }
});

test('gallery viewer files cover the entire collection and slow connections use the small opener',async()=>{
  const page=(await request('/',{headers:{ECT:'2g'}})).body;
  assert.match(page,/data-hero data-saving/);
  const photos=new Set([...page.matchAll(/<source srcset="\/photo\/320\/(IMG_[\d-]+)\.webp">/g)].map(m=>m[1]));
  assert.equal(photos.size,40);
  for(const id of photos){
    for(const ext of ['avif','webp']){
      const {width,height}=await require('sharp')(path.join(__dirname,'../public/images/viewer',id+'.'+ext)).metadata();
      assert.ok(width>0&&height>0,id);
    }
  }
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
    if(ukPath==='/'){
      assert.match(head,/name="google-site-verification" content="test-verification-code"/);
      const studio=JSON.parse(head.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)[1]);
      assert.equal(studio.areaServed.name,en?'Dnipro':'Дніпро');
      assert.equal(studio.logo,baseUrl+'/images/pava-logo.svg');
    }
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
  const routes=[...(await request('/sitemap.xml')).body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>new URL(m[1]).pathname);
  const seen=new Set();
  for(const route of [...routes,'/?photo=IMG_0485.webp','/en?photo=IMG_9679.webp']){
    const {body}=await request(route);
    assert.ok(body.includes('rel="canonical" href="'+baseUrl+route.split('?')[0]+'"'));
    assert.ok(body.includes('property="og:url" content="'+baseUrl+route+'"'));
    for(const [attr,value] of [['name="twitter:card"','summary_large_image'],['property="og:image:width"','1200'],['property="og:image:height"','630']]){
      assert.ok(body.includes(attr+' content="'+value+'"'),route+' '+attr);
    }
    const alt=body.match(/property="og:image:alt" content="([^"]+)"/)?.[1];
    assert.ok(alt,route);
    if(route.startsWith('/en'))assert.doesNotMatch(alt,/[а-яіїє]/i);
    const url=body.match(/property="og:image" content="([^"]+)"/)[1];
    assert.equal(new URL(url).origin,baseUrl);
    if(route.includes('?photo='))assert.equal(new URL(url).search,new URL(baseUrl+route).search);
    if(seen.has(url))continue;
    seen.add(url);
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
  const events=['quiz','telegram-booking','telegram-gift','telegram-contact'];
  for(const event of events){
    assert.equal((await request('/api/public-event/'+event,{method:'POST'})).response.status,204);
  }
  for(const [date,expected] of [[future(3),'Hello'],['2020-01-01',undefined]]){
    const result=await request(path,{method:'PUT',headers,body:JSON.stringify({message:'Hello',until:date})});
    assert.equal(result.response.status,204);
    assert.equal((await request('/api/studio')).body.announcement,expected);
  }
  const {body}=await request('/api/admin/activity',{headers});
  for(const event of events)assert.equal(body.counts.find(item=>item.event===event)?.total,1);
  assert.equal(body.history.filter(item=>item.action.includes('Оголошення')).length,2);
});
