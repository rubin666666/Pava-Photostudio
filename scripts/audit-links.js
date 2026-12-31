// Local-only by default. --external also probes the studio's public contact links.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const sharp=require('sharp');
const base='http://127.0.0.1:31176';
Object.assign(process.env,{
  PORT:'31176',PUBLIC_URL:base,DB_PATH:':memory:',NODE_ENV:'test',ADMIN_TOKEN:'test-only'
});
const {server,db}=require('../server');
const pages=new Map(),resources=new Map(),external=new Set(),anchors=new Map();
const errors=new Set();
const contactHosts=new Set(['www.google.com','maps.app.goo.gl','instagram.com','www.instagram.com','t.me']);
const imagePath=/\.(?:avif|webp|png|svg|jpe?g|gif)$/i;

function record(raw,from,image=false){
  if(!raw?.trim())return errors.add(from+' → empty URL');
  if(/^(?:data|blob):/i.test(raw))return;
  let url;
  try{url=new URL(raw,new URL(from,base));}
  catch{return errors.add(from+' → malformed URL: '+raw);}
  if(url.protocol==='mailto:' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(url.pathname))return;
  if(url.protocol==='tel:' && /^\+?\d{7,15}$/.test(url.pathname))return;
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password)
    return errors.add(from+' → invalid link protocol or credentials');
  if(url.origin!==base){
    if(url.protocol!=='https:'||!url.hostname.includes('.'))errors.add(from+' → invalid external link: '+url.hostname);
    else external.add(url.href);
    return;
  }
  const path=url.pathname+url.search;
  if(url.hash)anchors.set(url.href,from);
  if(path.endsWith('/not-found'))errors.add(from+' → '+path+': HTTP 404');
  if(!pages.has(path)&&!resources.has(path))resources.set(path,{from,image:image||imagePath.test(url.pathname)});
}

// Parse all references, even below the fold and on inactive picture sources.
// An inert template keeps the audit independent of browser network/cache choices.
function references(html){
  const template=document.createElement('template');
  template.innerHTML=html;
  const root=template.content;
  const links=[];
  for(const el of root.querySelectorAll('*')){
    for(const {name,value} of el.attributes){
      if(['href','src','poster','data-src','data-image','data-poster'].includes(name))
        links.push([value,el.localName==='img'||name==='poster'||el.rel==='icon']);
      if(['srcset','data-srcset','imagesrcset'].includes(name))
        for(const item of value.split(','))links.push([item.trim().split(/\s+/)[0],true]);
    }
    if(el.matches('meta[property="og:image"],meta[name="twitter:image"]'))links.push([el.content,true]);
  }
  return {
    ids:[...root.querySelectorAll('[id]')].map(el=>el.id),
    gallery:[...root.querySelectorAll('#studio-gallery img[src]')].map(el=>el.getAttribute('src').split('/').pop()),
    links
  };
}

async function checkResource([path,{from,image}]){
  try{
    const response=await fetch(base+path,{redirect:'manual',signal:AbortSignal.timeout(20000)});
    if(!response.ok)throw Error('HTTP '+response.status);
    const type=response.headers.get('content-type')||'';
    const body=Buffer.from(await response.arrayBuffer());
    if(!body.length)throw Error('empty response');
    if(image||type.startsWith('image/')){
      if(!type.startsWith('image/'))throw Error('expected an image, got '+type);
      // Decode the actual pixels, not just the header of a possibly truncated file.
      await sharp(body).resize(1,1).raw().toBuffer();
    }else if(type.startsWith('text/css')){
      for(const match of body.toString().matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"]*))\s*\)/gi)){
        const src=match[1]??match[2]??match[3].trim();
        if(!src.startsWith('#'))record(src,path);
      }
    }else if(path.endsWith('.webmanifest')){
      const manifest=JSON.parse(body);
      for(const icon of manifest.icons)record(icon.src,path,true);
      record(manifest.start_url,path);
    }else if(path.split('?')[0]==='/studio.js'){
      const sequence=body.toString().match(/const sequences\s*=\s*\{([^}]+)\}/)?.[1];
      if(!sequence)throw Error('hero sequence not found; update audit');
      if(sequence.includes("'classic'"))for(const size of ['wide','mobile'])record('/images/main/hero-'+size+'.webp',path);
      for(const [,theme,frames] of sequence.matchAll(/(light|dark):\s*\[([^\]]+)\]/g)){
        for(const [,id] of frames.matchAll(/['"](\d+(?:-\d+)?)['"]/g)){
          record('/images/main/IMG_'+id+'.webp',path);
          if(theme==='light')record('/photo/960/IMG_'+id+'.webp',path);
          if(id==='9680')record('/images/main/IMG_9680-mobile.webp',path);
        }
      }
    }
  }catch(error){errors.add(from+' → '+path+': '+error.message);}
}

// The server bundles styles and inlines scripts. Also read source templates so
// the individual inputs and the owner dashboard are not mistaken for leftovers.
function checkInventory(){
  const root=path.resolve(__dirname,'../public');
  const used=new Set([...resources.keys()].map(url=>decodeURIComponent(new URL(url,base).pathname)));
  for(const file of fs.readdirSync(root).filter(name=>name.endsWith('.html'))){
    const html=fs.readFileSync(path.join(root,file),'utf8');
    for(const [,url] of html.matchAll(/\b(?:href|src)=["'](\/?[\w.-]+\.(?:js|css))(?:\?[^"']*)?["']/g))
      used.add(new URL(url,base).pathname);
  }
  // These are read by config/studio.js and registered by experience.js.
  used.add('/images/pava-logo-hero.png');
  used.add('/sw.js');
  let count=0;
  for(const file of fs.readdirSync(root,{recursive:true})){
    const url='/'+file.split(path.sep).join('/');
    if(!url.startsWith('/images/')&&!/\.(?:js|css)$/.test(url))continue;
    if(!fs.statSync(path.join(root,file)).isFile())continue;
    count++;
    if(!used.has(url))errors.add('No known reference (check dynamic use): '+url);
  }
  console.log('Images, scripts and styles checked:',count);
}

async function checkExternal(raw){
  const url=new URL(raw);
  if(!contactHosts.has(url.hostname)||url.port)return console.warn('Not probed:',url.hostname);
  try{
    // Never follow remote redirects or send cookies, messages or query parameters.
    const result=await fetch(url.origin+url.pathname,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(6000)});
    if([404,410].includes(result.status))errors.add(url.hostname+url.pathname+' → HTTP '+result.status);
    else if(result.status>=400)console.warn('Inconclusive:',url.hostname,result.status);
  }catch{console.warn('Unreachable during check:',url.hostname);}
}

async function run(){
  const sitemap=await fetch(base+'/sitemap.xml');
  if(!sitemap.ok)throw Error('Missing sitemap');
  const routes=new Set([...((await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g))].map(m=>new URL(m[1]).pathname));
  for(const required of ['/','/en','/rules','/en/rules','/ideas','/en/ideas'])
    if(!routes.has(required))throw Error('Missing sitemap route: '+required);
  for(const path of ['/offline.html','/en/offline.html','/not-found','/en/not-found'])routes.add(path);
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const tab=await browser.newPage({offline:true});
    for(const path of routes){
      const response=await fetch(base+path,{redirect:'manual'});
      if(response.status!==(path.endsWith('/not-found')?404:200))errors.add(path+' → HTTP '+response.status);
      const result=await tab.evaluate(references,await response.text());
      pages.set(path,result);
    }
  }finally{await browser.close();}
  for(const [path,{links,gallery}] of pages){
    for(const [raw,image] of links)record(raw,path,image);
    if((path==='/'||path==='/en')&&!gallery.length)errors.add(path+' → no gallery photos');
    for(const file of gallery){
      record('/thumb/'+file,path,true);
      record('/images/viewer/'+file,path,true);
      record('/images/viewer/'+file.replace(/\.webp$/,'.avif'),path,true);
    }
  }
  for(const [href,from] of anchors){
    const {pathname,hash}=new URL(href);
    const target=pages.get(pathname);
    const id=decodeURIComponent(hash.slice(1));
    if(target?.ids.includes(id==='booking'?'booking-modal':id))continue;
    if(id.startsWith('photo=')&&target?.gallery.includes(id.slice(6)))continue;
    errors.add(from+' → missing anchor '+pathname+hash);
  }
  // CSS and manifests may append more entries to the map during iteration.
  const queue=resources.entries();
  await Promise.all(Array.from({length:4},async()=>{
    for(const entry of queue)await checkResource(entry);
  }));
  checkInventory();
  if(process.argv.includes('--external'))for(const url of external)await checkExternal(url);
  console.log('Pages:',pages.size,'Local assets:',resources.size,'Anchors:',anchors.size,'External URLs:',external.size);
  for(const error of errors)console.error(error);
  if(errors.size)process.exitCode=1;
}
run().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(()=>{
  server.closeAllConnections();
  server.close(()=>db.close());
});
