const sharp = require('sharp');
const path = require('node:path');
const image = name => path.join(__dirname, '../public/images', name);
const original = name => path.join(__dirname, '../assets/originals/gallery', name);
function portrait(input,id){
  return sharp(input).rotate().resize({width:2200,withoutEnlargement:true})
    .webp({quality:94,smartSubsample:true}).toFile(image('main/IMG_'+id+'.webp'));
}

async function generate(){
  const files=[];
  const folder=process.argv[2];
  if(folder==='--compact'){
    return [await sharp(image('main/hero-9679-hd.webp')).resize(960)
      .avif({quality:54}).toFile(image('main/hero-9679-compact.avif')),
      await sharp(image('main/hero-9679-hd.webp')).resize(960)
      .webp({quality:82,smartSubsample:true}).toFile(image('main/hero-9679-compact.webp'))];
  }
  if(folder && folder!=='--light-only'){
    // Build screen-specific files from the four originals, never an existing thumbnail.
    for(const file of ['9679.JPG','8421.PNG','9680.JPG','8423.PNG']){
      const source=path.join(folder,'IMG_'+file);
      const id=file.slice(0,4);
      const sizes=id==='9679'?[['hero-9679-compact',960,82],['hero-9679-mobile',1280,89],['hero-9679-wide',1680,91],['hero-9679-hd',2480,93]]:
        id==='9680'?[['IMG_9680-mobile',1280,89],['IMG_9680',2480,92]]:[['IMG_'+id,1179,94]];
      for(const [name,width,quality] of sizes){
        if(name==='hero-9679-compact')files.push(await sharp(source).rotate().resize(width)
          .avif({quality:54}).toFile(image('main/'+name+'.avif')));
        files.push(await sharp(source).rotate().resize({width,withoutEnlargement:true})
          .webp({quality,smartSubsample:true}).toFile(image('main/'+name+'.webp')));
      }
    }
    return files;
  }
  if(!folder)throw Error('Pass the folder containing the four originals, or --light-only.');
  // Keep each original portrait uncropped: framing depends on the screen ratio.
  const light=original('IMG_4041.JPEG');
  for(const [size,width,quality] of [['mobile',1280,88],['wide',2486,92]]){
    files.push(await sharp(light).rotate().resize({width,withoutEnlargement:true})
      .webp({quality,smartSubsample:true}).toFile(image('main/hero-light-'+size+'.webp')));
  }
  for(const file of ['4037.JPEG','4029.JPEG','0884.JPG']){
    files.push(await portrait(original('IMG_'+file),file.split('.')[0]));
  }
  return files;
}

generate().then(files => console.table(files.map(({width,height,size})=>({width,height,size}))))
  .catch(error=>{console.error(error);process.exitCode=1;});
