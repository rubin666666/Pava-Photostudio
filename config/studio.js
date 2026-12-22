const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const sharp = require('sharp');
const express = require('express');
const { PACKAGES } = require('./booking');

module.exports = function studio({ app, dbRun, dbGet, dbAll, dbPath, requireAdmin }) {
  const folder = path.resolve(dbPath === ':memory:' ? 'data' : path.dirname(dbPath), 'media');
  const discounts = [20,15,10];
  const prices = Object.values(PACKAGES).map(p => p.priceUah);
  const defaults = { prices, discounts, reviews: null };
  const ready = Promise.all([
    dbRun('CREATE TABLE IF NOT EXISTS studio (id INTEGER PRIMARY KEY, settings TEXT)'),
    dbRun('CREATE TABLE IF NOT EXISTS media (file TEXT PRIMARY KEY, kind TEXT, caption TEXT, tone TEXT, genre TEXT)'),
    dbRun('CREATE TABLE IF NOT EXISTS visits (day TEXT PRIMARY KEY, views INTEGER NOT NULL)'),
    dbRun('CREATE TABLE IF NOT EXISTS vouchers (code TEXT PRIMARY KEY, category INTEGER, until TEXT)'),
    dbRun('CREATE TABLE IF NOT EXISTS management (order_id TEXT PRIMARY KEY, secret TEXT UNIQUE, voucher TEXT UNIQUE)'),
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
  app.use('/media', express.static(folder, { index:false, immutable:true, maxAge:'1y' }));
  const previews = new Map();
  app.get('/thumb/:file',async(req,res)=>{
    const {file}=req.params;
    const original=/^IMG_[0-9-]+\.webp$/.test(file);
    if(!original&&!/^[a-f0-9-]{36}\.webp$/.test(file))return res.sendStatus(404);
    const src=path.join(original?path.join(__dirname,'../public/images/gallery'):folder,file);
    if(!fs.existsSync(src))return res.sendStatus(404);
    if(!previews.has(file)){
      if(previews.size>=128)previews.delete(previews.keys().next().value);
      previews.set(file,sharp(src).resize(96,120).webp({quality:70}).toBuffer());
    }
    res.type('webp').set('Cache-Control','public, max-age=86400').send(await previews.get(file));
  });
  app.get('/preview.jpg',async(_,res)=>{
    const image=await sharp(path.join(__dirname,'../public/images/main/IMG_7329.webp'))
      .resize(1200,630,{position:'attention'}).jpeg({quality:86}).toBuffer();
    res.type('jpg').set('Cache-Control','public, max-age=86400').send(image);
  });
  for (const font of ['manrope','cormorant-garamond']) {
    app.use('/fonts/'+font, express.static(path.join(__dirname,'../node_modules/@fontsource-variable',font)));
  }
  app.get('/api/studio', async (_,res)=>{
    const data = await settings();
    res.json({ ...data, media:await dbAll('SELECT * FROM media ORDER BY rowid DESC') });
  });
  app.post('/api/view',async (_,res)=>{
    await ready;
    await dbRun("INSERT INTO visits VALUES(date('now'),1) ON CONFLICT(day) DO UPDATE SET views=views+1");
    res.sendStatus(204);
  });
  app.get('/api/admin/stats',requireAdmin,async (_,res)=>{
    await ready;
    res.json(await dbGet(`SELECT COUNT(*) orders, COUNT(CASE WHEN status='paid' THEN 1 END) paid,
      (SELECT COALESCE(SUM(views),0) FROM visits WHERE day>=date('now','-29 days')) views
      FROM booking_orders WHERE created_at>=date('now','-29 days')`));
  });
  app.put('/api/admin/studio',requireAdmin,async (req,res)=>{
    const {prices,discounts,reviews}=req.body;
    const numbers=(list,n,max)=>Array.isArray(list)&&list.length===n&&list.every(v=>Number.isInteger(v)&&v>0&&v<=max);
    if(!numbers(prices,4,100000)||!numbers(discounts,3,99)||
       (reviews!==null&&(!Array.isArray(reviews)||reviews.length>24||reviews.some(r=>!r||typeof r.name!=='string'||!r.name.trim()||r.name.length>70||typeof r.text!=='string'||!r.text.trim()||r.text.length>600))))
      return res.status(400).json({error:'Перевірте суми, відсотки й відгуки.'});
    await ready;
    await dbRun('INSERT OR REPLACE INTO studio VALUES(1,?)',[JSON.stringify({prices,discounts,reviews})]);
    res.sendStatus(204);
  });
  app.post('/api/admin/vouchers',requireAdmin,async(req,res)=>{
    if(![0,1,2].includes(req.body.category)) return res.sendStatus(400);
    const code=crypto.randomBytes(10).toString('hex');
    await ready;
    await dbRun("INSERT INTO vouchers VALUES(?,?,datetime('now','+7 days'))",[code,req.body.category]);
    res.json({code});
  });
  app.post('/api/admin/media',requireAdmin,express.raw({type:['image/jpeg','image/png','image/webp','video/mp4'],limit:'40mb'}),async(req,res)=>{
    const {kind,tone,genre}=req.query;
    const caption=String(req.query.caption||'').trim().slice(0,160);
    const video=kind==='tour';
    if(!Buffer.isBuffer(req.body)||!caption||!['gallery','props','entrance','tour'].includes(kind)||
      (kind==='gallery'&&(!['white','black','red','brown'].includes(tone)||!['solo','pair','family','pets','group'].includes(genre))))
      return res.status(400).json({error:'Перевірте формат, опис і категорію.'});
    const file=crypto.randomUUID()+(video?'.mp4':'.webp');
    await fs.promises.mkdir(folder,{recursive:true});
    const dest=path.join(folder,file);
    try {
      if(video) {
        if(!req.is('video/mp4')||req.body.toString('ascii',4,8)!=='ftyp') throw Error();
        await fs.promises.writeFile(dest,req.body);
      } else {
        const image=sharp(req.body,{limitInputPixels:50000000});
        if(!['jpeg','png','webp'].includes((await image.metadata()).format)) throw Error();
        await image.rotate().resize(1800,2200,{fit:'inside',withoutEnlargement:true}).webp({quality:86}).toFile(dest);
      }
      await dbRun('INSERT INTO media VALUES(?,?,?,?,?)',[file,kind,caption,tone||null,genre||null]);
      res.json({file});
    } catch {
      await fs.promises.rm(dest,{force:true});
      res.status(400).json({error:'Не вдалося зберегти файл. Перевірте формат і розмір.'});
    }
  });
  app.delete('/api/admin/media/:file',requireAdmin,async(req,res)=>{
    const {file}=req.params;
    if(!/^[a-f0-9-]+\.(webp|mp4)$/.test(file)) return res.sendStatus(400);
    const result=await dbRun('DELETE FROM media WHERE file=?',[file]);
    if(result.changes) await fs.promises.rm(path.join(folder,file),{force:true});
    res.sendStatus(204);
  });
  return catalog;
};
