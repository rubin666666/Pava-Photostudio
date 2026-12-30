const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const sharp = require('sharp');
const express = require('express');
const { PACKAGES } = require('./booking');
const { DateTime } = require('luxon');

// Check MP4 container structure before publishing; a bare ftyp signature also matches HEIC.
function hasMovieBoxes(buffer) {
  let movie = false, media = false;
  if (buffer.length < 16 || buffer.toString('latin1',4,8) !== 'ftyp' || buffer.readUInt32BE(0) < 16) return false;
  for (let offset = 0; offset < buffer.length;) {
    if (buffer.length - offset < 8) return false;
    const type = buffer.toString('latin1',offset+4,offset+8);
    let size = buffer.readUInt32BE(offset) || buffer.length - offset;
    if (size === 1) {
      if (buffer.length - offset < 16) return false;
      size = Number(buffer.readBigUInt64BE(offset+8));
      if (size < 16) return false;
    }
    if (size < 8 || size > buffer.length - offset) return false;
    if (type === 'moov' && size > 16) movie = true;
    if (type === 'mdat' && size > 8) media = true;
    offset += size;
  }
  return movie && media;
}

module.exports = function studio({ app, dbRun, dbGet, dbAll, dbPath, requireAdmin }) {
  const folder = path.resolve(dbPath === ':memory:' ? 'data' : path.dirname(dbPath), 'media');
  const discounts = [20,15,10];
  const prices = Object.values(PACKAGES).map(p => p.priceUah);
  const defaults = { prices, discounts, reviews: null };
  const ready = Promise.all([
    dbRun('CREATE TABLE IF NOT EXISTS site_events (day TEXT, event TEXT, total INTEGER, PRIMARY KEY(day,event))'),
    dbRun('CREATE TABLE IF NOT EXISTS changes (id INTEGER PRIMARY KEY, action TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP)'),
    dbRun('CREATE TABLE IF NOT EXISTS announcement (id INTEGER PRIMARY KEY, message TEXT, until_day TEXT)'),
    dbRun('CREATE TABLE IF NOT EXISTS gallery_layout (id INTEGER PRIMARY KEY, files TEXT NOT NULL)'),
    dbRun('CREATE TABLE IF NOT EXISTS studio (id INTEGER PRIMARY KEY, settings TEXT)'),
    dbRun('CREATE TABLE IF NOT EXISTS media (file TEXT PRIMARY KEY, kind TEXT, caption TEXT, tone TEXT, genre TEXT)'),
    dbRun('CREATE TABLE IF NOT EXISTS visits (day TEXT PRIMARY KEY, views INTEGER NOT NULL)'),
  ]);
  async function settings() {
    await ready;
    const row = await dbGet('SELECT settings FROM studio WHERE id=1');
    return row ? JSON.parse(row.settings) : defaults;
  }
  async function catalog() {
    const data = await settings();
    return { ...data, packages: Object.values(PACKAGES).map((p,i)=>({...p, priceUah:data.prices[i]})) };
  }
  // Owner uploads can be withdrawn. Revalidate before reusing a cached copy.
  const photoCache=src=>path.dirname(src)===folder?'no-cache':'public, max-age=86400';
  app.use('/media', express.static(folder, { index:false,
    setHeaders:res=>res.setHeader('Cache-Control','no-cache') }));
  const previews = new Map();
  // Read uploads into memory so libvips cannot keep deleted photos locked on Windows.
  async function openPhoto(src) {
    return sharp(path.dirname(src)===folder ? await fs.promises.readFile(src) : src);
  }
  app.get('/icon/:size.png',async(req,res)=>{
    const size=Number(req.params.size);
    if(![192,512].includes(size))return res.sendStatus(404);
    const icon=await sharp(path.join(__dirname,'../public/images/pava-logo-hero.png'))
      .resize(size,size,{fit:'contain',background:'#211419'}).flatten({background:'#211419'}).png().toBuffer();
    res.type('png').set('Cache-Control','public, max-age=86400').send(icon);
  });
  app.get('/photo/:width/:file',async(req,res)=>{
    const {file}=req.params,width=Number(req.params.width);
    if(![320,640,960].includes(width)||!/^(IMG_[0-9-]+|[a-f0-9-]{36})\.webp$/.test(file))return res.sendStatus(404);
    const builtIn=/^IMG_420[89]\.webp$/.test(file)?'background':'gallery';
    const src=path.join(file.startsWith('IMG_')?path.join(__dirname,'../public/images',builtIn):folder,file);
    if(!fs.existsSync(src))return res.sendStatus(404);
    const key=width+'/'+file;
    if(!previews.has(key)){
      if(previews.size>=96)previews.delete(previews.keys().next().value);
      previews.set(key,openPhoto(src).then(image=>image.resize({width,withoutEnlargement:true}).webp({quality:width===320?69:80}).toBuffer()));
    }
    try{res.type('webp').set('Cache-Control',photoCache(src)).send(await previews.get(key));}
    catch{previews.delete(key);res.sendStatus(404);}
  });
  app.get('/thumb/:file',async(req,res)=>{
    const {file}=req.params;
    const original=/^IMG_[0-9-]+\.webp$/.test(file);
    if(!original&&!/^[a-f0-9-]{36}\.webp$/.test(file))return res.sendStatus(404);
    const src=path.join(original?path.join(__dirname,'../public/images/gallery'):folder,file);
    if(!fs.existsSync(src))return res.sendStatus(404);
    if(!previews.has(file)){
      if(previews.size>=128)previews.delete(previews.keys().next().value);
      previews.set(file,openPhoto(src).then(image=>image.resize(96,120).webp({quality:70}).toBuffer()));
    }
    try{res.type('webp').set('Cache-Control',photoCache(src)).send(await previews.get(file));}
    catch{previews.delete(file);res.sendStatus(404);}
  });
  app.get('/preview.jpg',async(req,res)=>{
    const file=req.query.photo;
    const cover=path.join(__dirname,'../public/images/main/hero-9679-wide.webp');
    let src=cover;
    if(typeof file==='string' && /^(IMG_[0-9-]+|[a-f0-9-]{36})\.webp$/.test(file)){
      const candidate=path.join(file.startsWith('IMG_')?path.join(__dirname,'../public/images/gallery'):folder,file);
      if(fs.existsSync(candidate))src=candidate;
    }
    const image=await (await openPhoto(src))
      .resize(1200,630,{position:src===cover?'north':'attention'}).jpeg({quality:86}).toBuffer();
    res.type('jpg').set('Cache-Control',photoCache(src)).send(image);
  });
  for (const font of ['manrope','cormorant-garamond']) {
    app.use('/fonts/'+font, express.static(path.join(__dirname,'../node_modules/@fontsource-variable',font)));
  }
  app.get('/api/studio', async (_,res)=>{
    const data = await settings();
    const layout=await dbGet('SELECT files FROM gallery_layout WHERE id=1');
    const announcement=await dbGet('SELECT message FROM announcement WHERE until_day>=?',[DateTime.now().setZone('Europe/Kyiv').toISODate()]);
    const media=await dbAll('SELECT * FROM media ORDER BY rowid DESC');
    const uploaded=new Set(media.filter(item=>item.kind==='gallery').map(item=>item.file));
    const order=layout?JSON.parse(layout.files).filter(file=>file.startsWith('IMG_')||uploaded.has(file)):[];
    res.json({ ...data, announcement:announcement?.message,order,media });
  });
  const events=['english','ideas','quiz','gallery','contact','telegram-booking','telegram-gift','telegram-contact','image-error','script-error'];
  app.post('/api/public-event/:name',async(req,res)=>{
    if(!events.includes(req.params.name))return res.sendStatus(400);
    await ready;
    await dbRun("INSERT INTO site_events VALUES(date('now'),?,1) ON CONFLICT(day,event) DO UPDATE SET total=total+1",[req.params.name]);
    res.sendStatus(204);
  });
  app.get('/api/admin/activity',requireAdmin,async(_,res)=>{
    await ready;
    const counts=await dbAll("SELECT event,SUM(total) AS total FROM site_events WHERE day>=date('now','-29 days') GROUP BY event");
    const history=await dbAll('SELECT action,created FROM changes ORDER BY id DESC LIMIT 50');
    const promo=await dbGet('SELECT message,until_day FROM announcement');
    res.json({counts,history,promo});
  });
  app.use('/api/admin',(req,res,next)=>{
    const action={'/schedule':'Розклад','/gallery-order':'Порядок галереї','/studio':'Тарифи й відгуки','/media':'Медіа','/announcement':'Оголошення'}['/'+req.path.split('/')[1]];
    if(action&&req.method!=='GET')res.once('finish',()=>{
      if(res.statusCode>=200&&res.statusCode<300)dbRun('INSERT INTO changes(action) VALUES(?)',[req.method+' · '+action]).catch(()=>console.error('Activity log unavailable'));
    });
    next();
  });
  app.put('/api/admin/announcement',requireAdmin,async(req,res)=>{
    if(typeof req.body?.message!=='string')return res.status(400).json({error:'Перевірте текст оголошення.'});
    const message=req.body.message.trim(),until=String(req.body.until||'');
    if(message.length>160||message&&(!/^\d{4}-\d\d-\d\d$/.test(until)||!DateTime.fromISO(until).isValid))
      return res.status(400).json({error:'Перевірте текст і дату завершення.'});
    await ready;
    if(message)await dbRun('INSERT OR REPLACE INTO announcement VALUES(1,?,?)',[message,until]);
    else await dbRun('DELETE FROM announcement');
    res.sendStatus(204);
  });
  app.put('/api/admin/gallery-order',requireAdmin,async(req,res)=>{
    const {order}=req.body||{};
    await ready;
    const originals=await fs.promises.readdir(path.join(__dirname,'../public/images/gallery'));
    const uploaded=await dbAll("SELECT file FROM media WHERE kind='gallery'");
    const files=new Set([...originals.filter(f=>f.endsWith('.webp')),...uploaded.map(m=>m.file)]);
    if(!Array.isArray(order)||order.length!==new Set(order).size||order.some(file=>!files.has(file)))
      return res.status(400).json({error:'Перевірте список фотографій.'});
    await dbRun('INSERT OR REPLACE INTO gallery_layout VALUES(1,?)',[JSON.stringify(order)]);
    res.sendStatus(204);
  });
  app.post('/api/view',async (_,res)=>{
    await ready;
    await dbRun("INSERT INTO visits VALUES(date('now'),1) ON CONFLICT(day) DO UPDATE SET views=views+1");
    res.sendStatus(204);
  });
  app.get('/api/admin/stats',requireAdmin,async (_,res)=>{
    await ready;
    res.json(await dbGet("SELECT COALESCE(SUM(views),0) views FROM visits WHERE day>=date('now','-29 days')"));
  });
  app.put('/api/admin/studio',requireAdmin,async (req,res)=>{
    const {prices,discounts,reviews}=req.body||{};
    const numbers=(list,n,max)=>Array.isArray(list)&&list.length===n&&list.every(v=>Number.isInteger(v)&&v>0&&v<=max);
    if(!numbers(prices,4,100000)||!numbers(discounts,3,99)||
       (reviews!==null&&(!Array.isArray(reviews)||reviews.length>24||reviews.some(r=>!r||typeof r.name!=='string'||!r.name.trim()||r.name.length>70||typeof r.text!=='string'||!r.text.trim()||r.text.length>600))))
      return res.status(400).json({error:'Перевірте суми, відсотки й відгуки.'});
    await ready;
    await dbRun('INSERT OR REPLACE INTO studio VALUES(1,?)',[JSON.stringify({prices,discounts,reviews})]);
    res.sendStatus(204);
  });
  app.post('/api/admin/media',requireAdmin,express.raw({type:['image/jpeg','image/png','image/webp','video/mp4'],limit:'40mb'}),async(req,res)=>{
    const {kind,tone,genre}=req.query;
    const caption=typeof req.query.caption==='string'?req.query.caption.trim():'';
    const video=kind==='tour';
    if(!Buffer.isBuffer(req.body)||!caption||caption.length>160||!['gallery','props','entrance','tour'].includes(kind)||
      (kind==='gallery'&&(!['white','black','red','brown'].includes(tone)||!['solo','pair','family','pets','group'].includes(genre))))
      return res.status(400).json({error:'Перевірте формат, опис і категорію.'});
    const file=crypto.randomUUID()+(video?'.mp4':'.webp');
    await fs.promises.mkdir(folder,{recursive:true});
    const dest=path.join(folder,file);
    try {
      if(video) {
        if(!req.is('video/mp4')||!hasMovieBoxes(req.body)) throw Error();
        await fs.promises.writeFile(dest,req.body);
      } else {
        const image=sharp(req.body,{limitInputPixels:50000000});
        const {format,pages}=await image.metadata();
        if(!['jpeg','png','webp'].includes(format)||!req.is('image/'+format)||pages>1) throw Error();
        await image.rotate().resize(1800,2200,{fit:'inside',withoutEnlargement:true}).webp({quality:86}).toFile(dest);
      }
      await ready;
      await dbRun('INSERT INTO media VALUES(?,?,?,?,?)',[file,kind,caption,kind==='gallery'?tone:null,kind==='gallery'?genre:null]);
      res.json({file});
    } catch {
      await fs.promises.rm(dest,{force:true});
      res.status(400).json({error:video?'Перевірте файл MP4.':'Виберіть фото JPEG, PNG або WebP до 50 Мп без анімації.'});
    }
  });
  app.use('/api/admin/media',(err,req,res,next)=>{
    if(err.type==='entity.too.large')return res.status(413).json({error:'Максимум 40 МБ на файл.'});
    next(err);
  });
  app.delete('/api/admin/media/:file',requireAdmin,async(req,res)=>{
    const {file}=req.params;
    if(!/^[a-f0-9-]+\.(webp|mp4)$/.test(file)) return res.sendStatus(400);
    await ready;
    if(await dbGet('SELECT file FROM media WHERE file=?',[file])){
      await fs.promises.rm(path.join(folder,file),{force:true});
      await dbRun('DELETE FROM media WHERE file=?',[file]);
      previews.delete(file);
      for(const width of [320,640,960])previews.delete(width+'/'+file);
    }
    res.sendStatus(204);
  });
  return catalog;
};
