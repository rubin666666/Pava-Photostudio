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
