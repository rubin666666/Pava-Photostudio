const sharp = require('sharp');
const path = require('node:path');
const {execFileSync}=require('node:child_process');
const image = name => path.join(__dirname, '../public/images', name);
// Original JPGs were removed during the first WebP conversion.
function original(name){
  const revision='ead2a3a811dfda634e3b2da2cc86fae1ccb6fd45';
  return execFileSync('git',['show',revision+':public/images/'+name+'.JPG'],{maxBuffer:32*1024*1024});
}
const main=original('main/IMG_7329');
function portrait(input,id){
  return sharp(input).rotate().resize({width:2200,withoutEnlargement:true})
    .webp({quality:94,smartSubsample:true}).toFile(image('main/IMG_'+id+'.webp'));
}

Promise.all([
  sharp(image('pava-logo-hero.png')).webp({lossless:true}).toFile(image('pava-logo-hero.webp')),
  sharp(main).resize({width:1280,withoutEnlargement:true}).webp({quality:88}).toFile(image('main/hero-mobile.webp')),
  sharp(main).webp({quality:94}).toFile(image('main/hero-wide.webp')),
  portrait(original('gallery/IMG_4463'),'4463'),
  portrait(image('gallery/IMG_1184.JPG'),'1184'),
  portrait(image('gallery/IMG_1305.JPG'),'1305'),
  portrait(original('main/IMG_3964'),'3964')
]).then(files => console.table(files.map(({width,height,size})=>({width,height,size}))))
  .catch(error=>{console.error(error);process.exitCode=1;});
