// Pages serves a static project subdirectory, not the Express app.
const fs=require('node:fs');
const path=require('node:path');
const sharp=require('sharp');
const base=new URL(process.argv[2]);
if(!/^https?:$/.test(base.protocol))throw Error('Invalid Pages URL');
const prefix=base.pathname.replace(/\/$/,'');
const out=path.resolve('pages-preview');
fs.cpSync('public',out,{recursive:true,force:false,filter:file=>!/^admin(?:\.|$)/.test(path.basename(file))});
for(const file of fs.readdirSync('public')){
  if(/^admin\./.test(file))continue;
  if(!/\.(html|js|css)$/.test(file))continue;
  const dest=path.join(out,file);
  let src=fs.readFileSync(path.join('public',file),'utf8');
  if(file.endsWith('.html')){
    src=src.replaceAll('__BASE__',base.origin+prefix)
      .replace('<html lang="uk">','<html lang="uk" data-preview>')
      .replace('<head>','<head><meta name="robots" content="noindex">')
      .replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>/g,'')
      .replace(/((?:src|href)=")\/(?=[\w.-]+\.(?:css|js)|fonts\/|images\/)/g,'$1'+prefix+'/');
  }else{
    src=src.replace(/(["'`(])\/(images|fonts|photo|thumb)\//g,'$1'+prefix+'/$2/');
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
  for(const file of fs.readdirSync(gallery)){
    if(!/^IMG_[\d-]+\.webp$/.test(file))continue;
    const source=sharp(path.join(gallery,file));
    await Promise.all(variants.map(([dir,width,height,quality])=>
      source.clone().resize(width,height,{withoutEnlargement:true})
        .webp({quality}).toFile(path.join(out,dir,file))));
  }
}
buildPreviews().catch(error=>{console.error(error);process.exitCode=1;});
for(const font of ['manrope','cormorant-garamond']){
  const source='node_modules/@fontsource-variable/'+font;
  const dest=path.join(out,'fonts',font);
  fs.mkdirSync(path.join(dest,'files'),{recursive:true});
  for(const file of ['index.css','LICENSE',...fs.readdirSync(source+'/files').map(f=>'files/'+f)]){
    if(fs.existsSync(path.join(source,file)))fs.copyFileSync(path.join(source,file),path.join(dest,file));
  }
}
