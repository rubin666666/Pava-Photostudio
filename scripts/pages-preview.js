// Pages serves a static project subdirectory, not the Express app.
const fs=require('node:fs');
const path=require('node:path');
const sharp=require('sharp');
const base=new URL(process.argv[2]);
if(!/^https?:$/.test(base.protocol))throw Error('Invalid Pages URL');
const prefix=base.pathname.replace(/\/$/,'');
const out=path.resolve(process.argv[3] || 'pages-preview');
const translate=require('../config/english');
const journal=require('../config/journal');
const homePhotos=require('../config/home-photos');
const rules=fs.readFileSync('config/rules.html','utf8');
const site=base.origin+prefix;
const routes=new Set(['/','/en','/rules','/en/rules',...journal.routes]);
function writePage(file,html){
  const dest=path.join(out,file);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  const output=html.replace(/<html lang="(uk|en)"/,'<html lang="$1" data-preview')
    .replace('<head>','<head><meta name="robots" content="noindex">')
    .replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>/g,'')
    .replace(/(src|href)="(\/|images\/|[\w.-]+\.(?:css|js))([^"]*)"/g,(_,attr,start,rest)=>{
      const target=(start==='/'?'':'/')+start+rest;
      const route=target.split(/[?#]/)[0];
      const slash=routes.has(route)&&route!=='/'?'/':'';
      return attr+'="'+prefix+route+slash+target.slice(route.length)+'"';
    })
    .replace(/(srcset="[^"]*")/g,value=>value.replace(/(^|[" ])\/?(images|photo)\//g,'$1'+prefix+'/$2/'));
  if(/__BASE__|<!-- studio rules -->|https?:\/\/(localhost|127\.0\.0\.1|example\.invalid)\b/.test(output))
    throw Error('Unresolved configuration in '+file);
  fs.writeFileSync(dest,output);
}
// The static preview has no owner dashboard or server-generated icons.
const skipPreview=file=>/^(?:admin(?:\.|$)|dashboard\.(?:js|css)$|editor\.js$|pava-logo-hero\.png$)/.test(path.basename(file));
fs.cpSync('public',out,{recursive:true,filter:file=>!skipPreview(file)});
for(const route of journal.routes)writePage(route.slice(1)+'/index.html',journal.render(route,site));
for(const file of fs.readdirSync('public')){
  if(skipPreview(file))continue;
  if(!/\.(html|js|css)$/.test(file))continue;
  const dest=path.join(out,file);
  let src=fs.readFileSync(path.join('public',file),'utf8');
  if(file.endsWith('.html')){
    src=src.replaceAll('__BASE__',site).replace('<!-- studio rules -->',file==='rules.html'?rules.replaceAll('h3>','h2>'):rules);
    if(file==='index.html'){
      src=homePhotos(src);
      writePage('en/index.html',translate(src,site));
    }
    if(file==='rules.html'){
      writePage('rules/index.html',src);
      writePage('en/rules/index.html',translate(src,site)
        .replace('href="/en/rules" lang="en">EN','href="/rules" lang="uk">UA')
        .replace('href="/"','href="/en"').replaceAll('href="/#','href="/en#'));
    }
    writePage(file,src);
    continue;
  }else{
    src=src.replace(/(["'`(])\/(images|fonts|type|photo|thumb)\//g,'$1'+prefix+'/$2/');
    if(file==='minimal.js')src=src.replaceAll("'/ideas'","'"+prefix+"/ideas/'").replaceAll("'/en/ideas'","'"+prefix+"/en/ideas/'");
  }
  fs.writeFileSync(dest,src);
}
// Pages has no Express image routes. Supply the same sizes used by the
// gallery, comparison panels and mobile menu under the project base path.
async function buildPreviews(){
  const gallery=path.join(out,'images/gallery');
  const variants=[['thumb',96,120,70],['photo/320',320,null,69],
    ['photo/640',640,null,80],['photo/960',960,null,80]];
  for(const [dir] of variants)fs.mkdirSync(path.join(out,dir),{recursive:true});
  for(const file of ['IMG_4208.webp','IMG_4209.webp']){
    const source=sharp(path.join(out,'images/background',file));
    for(const width of [320,640]){
      await source.clone().resize({width,withoutEnlargement:true}).webp({quality:width===320?69:80})
        .toFile(path.join(out,'photo',String(width),file));
    }
  }
  for(const file of fs.readdirSync(gallery)){
    if(!/^IMG_[\d-]+\.webp$/.test(file))continue;
    const source=sharp(path.join(gallery,file));
    await Promise.all(variants.map(([dir,width,height,quality])=>
      source.clone().resize(width,height,{withoutEnlargement:true})
        .webp({quality}).toFile(path.join(out,dir,file))));
  }
}
buildPreviews().then(()=>{
  for(const route of routes){
    const html=fs.readFileSync(path.join(out,route,'index.html'),'utf8');
    for(const [,url] of html.matchAll(/<a\b[^>]*\bhref="(\/[^"]*)"/g)){
      const dest=url.split(/[?#]/)[0];
      if(!dest.startsWith(prefix+'/')||!fs.existsSync(path.join(out,dest.slice(prefix.length),'index.html')))
        throw Error('Broken Pages route: '+route+' -> '+url);
    }
  }
  console.log('Pages navigation OK:',routes.size);
}).catch(error=>{console.error(error);process.exitCode=1;});
for(const font of ['manrope','cormorant-garamond']){
  const source='node_modules/@fontsource-variable/'+font;
  const dest=path.join(out,'fonts',font);
  fs.mkdirSync(path.join(dest,'files'),{recursive:true});
  for(const file of ['index.css','LICENSE',...fs.readdirSync(source+'/files').map(f=>'files/'+f)]){
    if(fs.existsSync(path.join(source,file)))fs.copyFileSync(path.join(source,file),path.join(dest,file));
  }
}
