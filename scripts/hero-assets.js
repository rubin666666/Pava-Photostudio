const sharp = require('sharp');
const path = require('node:path');
const {execFileSync}=require('node:child_process');
const image = name => path.join(__dirname, '../public/images', name);
// Original JPGs were removed during the first WebP conversion.
function original(name){
  const revision='ead2a3a811dfda634e3b2da2cc86fae1ccb6fd45';
  return execFileSync('git',['show',revision+':public/images/'+name+'.JPG'],{maxBuffer:32*1024*1024});
}
function portrait(input,id){
  return sharp(input).rotate().resize({width:2200,withoutEnlargement:true})
    .webp({quality:94,smartSubsample:true}).toFile(image('main/IMG_'+id+'.webp'));
}

async function generate(){
  const files=[];
  if(!process.argv.includes('--light-only')){
    const main=original('main/IMG_7329');
    files.push(await sharp(main).resize({width:1280,withoutEnlargement:true}).webp({quality:88}).toFile(image('main/hero-mobile.webp')));
    files.push(await sharp(main).webp({quality:94}).toFile(image('main/hero-wide.webp')));
    files.push(await portrait(original('gallery/IMG_4463'),'4463'));
    files.push(await portrait(image('gallery/IMG_1184.JPG'),'1184'));
    files.push(await portrait(image('gallery/IMG_1305.JPG'),'1305'));
    files.push(await portrait(original('main/IMG_3964'),'3964'));
  }
  // Keep each original portrait uncropped: framing depends on the screen ratio.
  const light=image('gallery/IMG_4041.JPEG');
  for(const [size,width,quality] of [['mobile',1280,88],['wide',2486,92]]){
    files.push(await sharp(light).rotate().resize({width,withoutEnlargement:true})
      .webp({quality,smartSubsample:true}).toFile(image('main/hero-light-'+size+'.webp')));
  }
  for(const file of ['4037.JPEG','4029.JPEG','0884.JPG']){
    files.push(await portrait(image('gallery/IMG_'+file),file.split('.')[0]));
  }
  return files;
}

generate().then(files => console.table(files.map(({width,height,size})=>({width,height,size}))))
  .catch(error=>{console.error(error);process.exitCode=1;});
