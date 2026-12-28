const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const sharp = require('sharp');
const express = require('express');
const { PACKAGES } = require('./booking');
const { DateTime } = require('luxon');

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
    const src=path.join(file.startsWith('IMG_')?path.join(__dirname,'../public/images/gallery'):folder,file);
    if(!fs.existsSync(src))return res.sendStatus(404);
    const key=width+'/'+file;
    if(!previews.has(key)){
      if(previews.size>=96)previews.delete(previews.keys().next().value);
      previews.set(key,sharp(src).resize({width,withoutEnlargement:true}).webp({quality:width===320?69:80}).toBuffer());
    }
    try{res.type('webp').set('Cache-Control','public, max-age=86400').send(await previews.get(key));}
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
      previews.set(file,sharp(src).resize(96,120).webp({quality:70}).toBuffer());
    }
    try{res.type('webp').set('Cache-Control','public, max-age=86400').send(await previews.get(file));}
    catch{previews.delete(file);res.sendStatus(404);}
  });
  app.get('/preview.jpg',async(req,res)=>{
    const file=req.query.photo;
    let src=path.join(__dirname,'../public/images/main/IMG_7329.webp');
    if(typeof file==='string' && /^(IMG_[0-9-]+|[a-f0-9-]{36})\.webp$/.test(file)){
      const candidate=path.join(file.startsWith('IMG_')?path.join(__dirname,'../public/images/gallery'):folder,file);
      if(fs.existsSync(candidate))src=candidate;
    }
    const image=await sharp(src)
      .resize(1200,630,{position:'attention'}).jpeg({quality:86}).toBuffer();
    res.type('jpg').set('Cache-Control','public, max-age=86400').send(image);
  });
  for (const font of ['manrope','cormorant-garamond']) {
    app.use('/fonts/'+font, express.static(path.join(__dirname,'../node_modules/@fontsource-variable',font)));
  }
  app.get('/api/studio', async (_,res)=>{
    const data = await settings();
    const layout=await dbGet('SELECT files FROM gallery_layout WHERE id=1');
    const announcement=await dbGet('SELECT message FROM announcement WHERE until_day>=?',[DateTime.now().setZone('Europe/Kyiv').toISODate()]);
    res.json({ ...data, announcement:announcement?.message,order:layout?JSON.parse(layout.files):[], media:await dbAll('SELECT * FROM media ORDER BY rowid DESC') });
  });
  const events=['english','ideas','quiz','gallery','contact','image-error','script-error'];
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
    const action={'/gallery-order':'Порядок галереї','/studio':'Тарифи й відгуки','/media':'Медіа','/announcement':'Оголошення'}['/'+req.path.split('/')[1]];
    if(action&&req.method!=='GET')res.once('finish',()=>{
      if(res.statusCode>=200&&res.statusCode<300)dbRun('INSERT INTO changes(action) VALUES(?)',[req.method+' · '+action]).catch(()=>console.error('Activity log unavailable'));
    });
    next();
  });
  app.put('/api/admin/announcement',requireAdmin,async(req,res)=>{
    const message=String(req.body.message||'').trim(),until=String(req.body.until||'');
    if(message.length>160||message&&(!/^\d{4}-\d\d-\d\d$/.test(until)||!DateTime.fromISO(until).isValid))
      return res.status(400).json({error:'Перевірте текст і дату завершення.'});
    await ready;
    if(message)await dbRun('INSERT OR REPLACE INTO announcement VALUES(1,?,?)',[message,until]);
    else await dbRun('DELETE FROM announcement');
    res.sendStatus(204);
  });
  app.put('/api/admin/gallery-order',requireAdmin,async(req,res)=>{
    const {order}=req.body;
    const originals=await fs.promises.readdir(path.join(__dirname,'../public/images/gallery'));
    const uploaded=await dbAll("SELECT file FROM media WHERE kind='gallery'");
    const files=new Set([...originals.filter(f=>f.endsWith('.webp')),...uploaded.map(m=>m.file)]);
    if(!Array.isArray(order)||order.length!==new Set(order).size||order.some(file=>!files.has(file)))
      return res.status(400).json({error:'Перевірте список фотографій.'});
    await dbRun('INSERT OR REPLACE INTO gallery_layout VALUES(1,?)',[JSON.stringify(order)]);
    res.sendStatus(204);
  });
  app.get('/api/admin/dashboard',requireAdmin,async(req,res)=>{
    const month=DateTime.fromFormat(String(req.query.month),'yyyy-MM',{zone:'Europe/Kyiv'});
    if(!month.isValid)return res.status(400).json({error:'Неправильний місяць.'});
    const start=month.startOf('month').toISODate(),end=month.endOf('month').toISODate();
    const intervals=await dbAll(`SELECT booking_date AS day,start_minutes AS start,end_minutes AS finish,status
      FROM booking_orders WHERE booking_date BETWEEN ? AND ? AND
      (status='paid' OR (status='pending_payment' AND expires_at>datetime('now')))
      UNION ALL SELECT booking_date,start_minutes,end_minutes,'blocked' FROM blocked_slots
      WHERE booking_date BETWEEN ? AND ? ORDER BY day,start`,[start,end,start,end]);
    const series=await dbAll(`SELECT date(created_at) AS day,COUNT(*) AS total,
      SUM(CASE WHEN status='paid' THEN 1 ELSE 0 END) AS paid
      FROM booking_orders WHERE created_at>=date('now','-29 days') GROUP BY day ORDER BY day`);
    const plans=await dbAll(`SELECT package_id AS id, COUNT(*) AS total FROM booking_orders
      WHERE created_at>=date('now','-29 days') AND status='paid' GROUP BY package_id`);
    res.json({intervals,series,plans,today:DateTime.utc().toISODate()});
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
