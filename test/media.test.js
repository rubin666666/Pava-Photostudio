const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');
const { once } = require('node:events');

let folder, server, db, base;
const auth = { authorization:'Bearer media-test' };
const gallery = '/api/admin/media?kind=gallery&tone=white&genre=pair&caption=Portrait';
const read = url => fetch(base+url).then(res=>res.json());
const put = (url,body) => fetch(base+'/api/admin/'+url,{
  method:'PUT',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify(body)
});
const upload = (body,type,url=gallery) => fetch(base+url,{
  method:'POST',headers:{...auth,'Content-Type':type},body
});

before(async()=>{
  folder=await fs.mkdtemp(path.join(os.tmpdir(),'pava-media-'));
  Object.assign(process.env,{NODE_ENV:'test',PORT:'0',ADMIN_TOKEN:'media-test',DB_PATH:path.join(folder,'test.db')});
  ({server,db}=require('../server'));
  if(!server.listening)await once(server,'listening');
  base='http://127.0.0.1:'+server.address().port;
});
after(async()=>{
  if(server)await new Promise(resolve=>server.close(resolve));
  if(db)await new Promise(resolve=>db.close(resolve));
  if(folder)await fs.rm(folder,{recursive:true,force:true});
});

test('health fails closed for full disk or missing media and recovers',async t=>{
  const check=async status=>assert.equal((await fetch(base+'/health')).status,status);
  await check(200);
  const disk=t.mock.method(fs,'statfs',async()=>({bavail:0,bsize:4096}));
  try{await check(503);}finally{disk.mock.restore();}
  const dir=path.join(folder,'media');
  await fs.rename(dir,dir+'-offline');
  try{await check(503);}finally{await fs.rename(dir+'-offline',dir);}
  await check(200);
});

test('owner prices propagate to booking, invalid settings do not replace valid reviews',async()=>{
  const settings={prices:[750,1250,1620,2250],discounts:[12,8,5],reviews:[{name:'Анна',text:'Дякую!'}]};
  assert.equal((await put('studio',settings)).status,204);
  assert.equal((await put('studio',{...settings,discounts:[12,100,5]})).status,400);
  assert.equal((await put('studio',{...settings,reviews:[{name:' ',text:'x'}]})).status,400);
  const data=await read('/api/studio');
  assert.deepEqual(data.reviews,settings.reviews);
  assert.deepEqual(data.discounts,settings.discounts);
  assert.deepEqual((await read('/api/booking/config')).packages.map(p=>p.priceUah),settings.prices);
});

test('uploaded portrait is oriented, scaled, stripped of metadata and removed from gallery order',async()=>{
  const input=await sharp({create:{width:2400,height:1200,channels:3,background:'#896050'}})
    .withMetadata({orientation:6}).jpeg().toBuffer();
  assert.equal((await fetch(base+gallery,{method:'POST'})).status,401);
  const res=await upload(input,'image/jpeg');
  assert.equal(res.status,200);
  const {file}=await res.json();
  assert.match(file,/^[a-f0-9-]{36}\.webp$/);
  for(const [url,w,h] of [['/media/',1100,2200],['/photo/320/',320,640],['/thumb/',96,120]]){
    const image=await fetch(base+url+file);
    assert.equal(image.headers.get('cache-control'),'no-cache');
    const {width,height,format,exif}=await sharp(Buffer.from(await image.arrayBuffer())).metadata();
    assert.deepEqual([width,height,format,exif],[w,h,'webp',undefined]);
  }
  assert.equal((await put('gallery-order',{order:[file,file]})).status,400);
  assert.equal((await put('gallery-order',{order:[file]})).status,204);
  assert.deepEqual((await read('/api/studio')).order,[file]);
  assert.equal((await fetch(base+'/api/admin/media/'+file,{method:'DELETE',headers:auth})).status,204);
  const data=await read('/api/studio');
  assert.deepEqual(data.order,[]);
  assert.deepEqual(data.media,[]);
  assert.equal((await fetch(base+'/photo/320/'+file)).status,404);
  assert.equal((await fetch(base+'/thumb/'+file)).status,404);
  assert.equal((await fetch(base+'/media/'+file)).status,404);
});

test('rejected uploads leave no files or media records',async()=>{
  const png=await sharp({create:{width:1,height:1,channels:3,background:'white'}}).png().toBuffer();
  assert.equal((await upload(png,'image/webp')).status,400);
  assert.equal((await upload(png,'image/png',gallery.replace('pair','unknown'))).status,400);
  assert.equal((await upload(Buffer.from('0000ftyp'),'video/mp4','/api/admin/media?kind=tour&caption=tour')).status,400);
  assert.deepEqual((await read('/api/studio')).media,[]);
  assert.deepEqual(await fs.readdir(path.join(folder,'media')),[]);
});

test('broken and oversized portraits do not alter existing media',async()=>{
  const image=await sharp({create:{width:120,height:80,channels:3,background:'red'}}).jpeg().toBuffer();
  const accepted=await upload(image,'image/jpeg');
  assert.equal(accepted.status,200);
  const {file}=await accepted.json();
  const original=await read('/api/studio');
  const broken=await upload(image.subarray(0,Math.floor(image.length/2)),'image/jpeg');
  assert.equal(broken.status,400);
  const large=await upload(Buffer.alloc(40*1024*1024+1),'image/jpeg');
  assert.equal(large.status,413);
  assert.match((await large.json()).error,/40 МБ/);
  assert.deepEqual((await read('/api/studio')).media,original.media);
  assert.deepEqual(await fs.readdir(path.join(folder,'media')),[file]);
  assert.equal((await fetch(base+'/media/'+file)).status,200);
});
