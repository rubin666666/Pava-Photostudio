const crypto = require('crypto');
const express = require('express');
const compression = require('compression');
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const { currentKyivDate } = require('./config/booking');

const app = express();
const PORT = process.env.PORT || 3000;
const PUBLIC_URL = String(process.env.PUBLIC_URL || '').replace(/\/$/, '');
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
// The production Compose network exposes only Caddy, not the app port.
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

const dataDir = path.join(__dirname, 'data');
const dbPath = process.env.DB_PATH || path.join(dataDir, 'bookings.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.run('PRAGMA journal_mode = WAL');
  db.run(`CREATE TABLE IF NOT EXISTS schedule (
    day TEXT PRIMARY KEY, revision INTEGER NOT NULL, cells TEXT NOT NULL
  )`);
  db.run(`
    CREATE TABLE IF NOT EXISTS blocked_slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_date TEXT NOT NULL,
      start_minutes INTEGER NOT NULL,
      end_minutes INTEGER NOT NULL,
      reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
});

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self' 'sha256-"+themeHash+"'",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self'",
      "img-src 'self' data: blob:",
      "frame-src 'self'",
      "connect-src 'self'",
      "form-action 'self'",
      "base-uri 'self'",
      "object-src 'none'",
    ].join('; '),
  });
  if (process.env.NODE_ENV === 'production') {
    res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  if (/^\/(admin(\.html)?\/?|health|api\/.*)$/i.test(req.path)) {
    res.set({'Cache-Control':'no-store', 'X-Robots-Tag':'noindex, nofollow'});
  }
  next();
});
// Compress public HTML, CSS and scripts, not API responses containing private data.
const compressPublic = compression({level:5});
app.use((req,res,next)=>{
  if((req.method==='GET'||req.method==='HEAD') && !req.path.startsWith('/api/'))
    return compressPublic(req,res,next);
  next();
});
const requireAdmin = require('./config/admin-access')(app, ADMIN_TOKEN);
app.use('/api/admin/studio', express.json({ limit: '64kb' }));
app.use(express.json({ limit: '20kb' }));

const base = /^https?:\/\/[a-z0-9.:-]+$/i.test(PUBLIC_URL) ? PUBLIC_URL : '';
const translate = require('./config/english');
const rules = fs.readFileSync(path.join(__dirname,'config/rules.html'),'utf8');
const template = file => fs.readFileSync(path.join(__dirname,'public',file),'utf8').replaceAll('__BASE__',base);
const verification = process.env.GOOGLE_SITE_VERIFICATION || '';
const siteMeta = /^[a-zA-Z0-9_-]{8,256}$/.test(verification)
  ? '<meta name="google-site-verification" content="'+verification+'">' : '';
// Resolve the saved theme and preload its portrait without a blocking round trip.
// Only this exact local script is allowed inline, including on Windows checkouts.
const themeCode=template('theme.js').replace(/\r\n?/g,'\n');
const themeHash=crypto.createHash('sha256').update(themeCode).digest('base64');
const inlineTheme=html=>html.replace(/<script src="\/theme\.js[^"]*" data-hero><\/script>/,
  ()=>'<script data-hero>'+themeCode+'</script>');
// Keep individual stylesheets in the static preview. Serve one versioned file
// from Express so mobile browsers don't wait for eleven blocking requests.
const homeTemplate = template('index.html').replace(/<!-- begin home styles -->([^]*?)<!-- end home styles -->/,(_,links)=>{
  const css=Array.from(links.matchAll(/href="\/?([\w./-]+\.css)(?:\?[^"]*)?"/g),([,file])=>{
    if(!file.startsWith('fonts/'))return template(file);
    const font=file.split('/')[1];
    return fs.readFileSync(require.resolve('@fontsource-variable/'+font+'/index.css'),'utf8')
      .replaceAll('./files/', '/fonts/'+font+'/files/');
  }).join('\n');
  const version=crypto.createHash('sha256').update(css).digest('hex').slice(0,16);
  const href='/home-'+version+'.css';
  app.get(href,(_,res)=>res.type('css').set('Cache-Control','public, max-age=31536000, immutable').send(css));
  return '<link rel="stylesheet" href="'+href+'">';
}).replace('<!-- studio rules -->',rules)
  .replace('</head>',siteMeta+'</head>');
const homepage=inlineTheme(homeTemplate);
const englishHomepage=inlineTheme(translate(homeTemplate,base));
const englishOffline = translate(template('offline.html'),base);
app.get('/en/offline.html',(_,res)=>res.type('html').send(englishOffline));
const rulesPage = template('rules.html').replace('<!-- studio rules -->',rules.replaceAll('h3>', 'h2>'));
const englishRules = translate(rulesPage,base)
  .replace('rel="canonical" href="'+base+'/rules"', 'rel="canonical" href="'+base+'/en/rules"')
  .replace('property="og:url" content="'+base+'/rules"', 'property="og:url" content="'+base+'/en/rules"')
  .replace('href="/en/rules" lang="en">EN', 'href="/rules" lang="uk">UA')
  .replace('href="/"', 'href="/en"').replaceAll('href="/#', 'href="/en#');
app.get(['/rules','/rules.html','/en/rules'],(req,res)=>{
  res.type('html').send(req.path.startsWith('/en/')?englishRules:rulesPage);
});
require('./config/journal')(app,base);
app.get('/robots.txt',(_,res)=>{
  res.type('text/plain').send('User-agent: *\nAllow: /\n'+(base?'Sitemap: '+base+'/sitemap.xml\n':''));
});
app.get(['/','/index.html','/en'],(req,res)=>{
  if(req.path==='/en/')return res.redirect(301,'/en'+req.url.slice(4));
  const english=req.path==='/en';
  const content=english?englishHomepage:homepage;
  const canonical=base+(english?'/en':'/');
  const saving=req.get('Save-Data')==='on'||/^(slow-2g|2g|3g)$/i.test(req.get('ECT')||'');
  const template=saving?content.replace(' data-hero>', ' data-hero data-saving>'):content;
  const photo=req.query.photo;
  const page=typeof photo==='string' && /^(IMG_[0-9-]+|[a-f0-9-]{36})\.webp$/.test(photo)
    ? template.replace('og:url" content="'+canonical+'"','og:url" content="'+canonical+'?photo='+photo+'"')
      .replace('/preview.jpg"', '/preview.jpg?photo='+photo+'"')
    : template;
  res.set('Cache-Control','no-cache').vary('Save-Data').vary('ECT').type('html').send(page.replace(
    /<source srcset="images\/gallery\/(IMG_[\d-]+\.webp)" type="image\/webp" \/>/g,
    (_,file)=>saving ? `<source srcset="/photo/320/${file}">`
      : `<source sizes="auto, (max-width:900px) 49vw, (min-width:2100px) 500px, min(33vw, 385px)" srcset="/photo/320/${file} 320w, /photo/640/${file} 640w, /photo/960/${file} 960w, /images/gallery/${file} 1200w">`
  ).replace(/<img src="\/images\/background\/(IMG_420[89]\.webp)"/g,
    (tag,file)=>tag+' fetchpriority="low" sizes="(max-width:900px) 53vw, 360px" srcset="'+
      (saving?'/photo/320/'+file:`/photo/320/${file} 320w, /photo/640/${file} 640w, /images/background/${file} 900w`)+'"'
  ).replace(/<img src="images\/gallery\/(IMG_[\d-]+\.webp)" alt="" loading="lazy"/g,
    (_,file)=>'<img src="images/gallery/'+file+'" alt="" loading="lazy" sizes="auto, (max-width:760px) 45vw, 290px" srcset="'+
      (saving?[320]:[320,640,960]).map(w=>'/photo/'+w+'/'+file+' '+w+'w').join(', ')+'"'
  ));
});
app.use(express.static(path.join(__dirname, 'public'),{
  setHeaders(res,file){
    if(/\.(?:html|js|css)$/i.test(file))res.set('Cache-Control','no-cache');
    if(/\.(?:webp|avif|jpg|png|svg|woff2)$/i.test(file))res.set('Cache-Control','public, max-age=86400, stale-while-revalidate=604800');
  }
}));

const dbAll = (sql, params = []) => new Promise((resolve, reject) => {
  db.all(sql, params, (error, rows) => (error ? reject(error) : resolve(rows)));
});
const dbGet = (sql, params = []) => new Promise((resolve, reject) => {
  db.get(sql, params, (error, row) => (error ? reject(error) : resolve(row)));
});
const dbRun = (sql, params = []) => new Promise((resolve, reject) => {
  db.run(sql, params, function callback(error) {
    if (error) reject(error);
    else resolve({ changes: this.changes, lastID: this.lastID });
  });
});

const catalog = require('./config/studio')({app,dbRun,dbGet,dbAll,dbPath,requireAdmin});
app.locals.catalog=catalog;
require('./config/manage')({app,dbGet,dbAll,dbRun,catalog,requireAdmin});

app.get('/api/admin/blocks', requireAdmin, async (_, res) => {
  try {
    return res.json(await dbAll('SELECT * FROM blocked_slots ORDER BY booking_date, start_minutes'));
  } catch (error) {
    return res.status(500).json({ error: 'Не вдалося завантажити блокування.' });
  }
});

app.delete('/api/admin/blocks/:id', requireAdmin, async (req, res) => {
  const result = await dbRun('DELETE FROM blocked_slots WHERE id = ?', [Number(req.params.id)]);
  return result.changes ? res.status(204).end() : res.status(404).json({ error: 'Блокування не знайдено.' });
});

const storageRoot=path.dirname(path.resolve(dbPath));
const mediaRoot=path.join(storageRoot,'media');
if(dbPath!==':memory:')fs.mkdirSync(mediaRoot,{recursive:true});
app.get('/health', async (_, res) => {
  try {
    await dbGet('SELECT revision FROM schedule LIMIT 1');
    if(dbPath!==':memory:'){
      for(const folder of [storageRoot,mediaRoot]){
        const stats=await fs.promises.statfs(folder);
        if(stats.bavail*stats.bsize<64*1024*1024)throw Error('Low disk space');
        if(!(await fs.promises.stat(folder)).isDirectory())throw Error('Missing storage');
        await fs.promises.access(folder,fs.constants.R_OK|fs.constants.W_OK|fs.constants.X_OK);
      }
    }
    return res.json({ status: 'ok' });
  } catch (error) {
    return res.status(503).json({ status: 'error' });
  }
});

app.get('/admin', (_, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

app.use('/api', (_, res) => res.status(404).json({ error: 'API endpoint не знайдено.' }));
app.use('/api', (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status === 413 ? 413 : err.status === 400 ? 400 : 500;
  if (status === 500) console.error('API error', req.method, err.code || 'internal');
  res.status(status).json({error: status === 413 ? 'Завеликий розмір даних.' : 'Не вдалося обробити запит.'});
});
const notFound = template('404.html');
const englishNotFound = translate(notFound,base).replace('href="/"','href="/en"');
app.use((req,res)=>res.status(404).type('html').send(req.path.startsWith('/en/')?englishNotFound:notFound));

if (dbPath !== ':memory:' && process.env.NODE_ENV !== 'test') {
  const backup = async () => {
    const dir = path.join(path.dirname(dbPath),'backups');
    const name = 'pava-'+currentKyivDate()+'.db';
    try {
      await fs.promises.mkdir(dir,{recursive:true,mode:0o700});
      const dest = path.join(dir,name);
      if (fs.existsSync(dest)) return;
      const temp = dest+'.'+crypto.randomUUID();
      await dbRun('VACUUM INTO ?', [temp]);
      await fs.promises.rename(temp,dest);
      const copies = (await fs.promises.readdir(dir)).filter(f=>/^pava-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort();
      for(const file of copies.slice(0,-7)) await fs.promises.unlink(path.join(dir,file));
    } catch { console.error('PAVA database backup failed'); }
  };
  setInterval(backup,3600000).unref();
  backup();
}
const host=process.env.NODE_ENV==='test'?'127.0.0.1':process.env.PAVA_HOST||undefined;
const server = app.listen(PORT, host, () => {
  console.log(`Pava Photostudio is running on http://localhost:${server.address().port}`);
});

function shutdown() {
  server.close(() => db.close(() => process.exit(0)));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
if(require.main===module && process.env.NODE_ENV==='test' && process.send){
  server.once('listening',()=>process.send(server.address().port));
  process.once('disconnect',shutdown);
}
module.exports = {server,db};
