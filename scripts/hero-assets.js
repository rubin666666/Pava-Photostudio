const sharp = require('sharp');
const path = require('node:path');
const image = name => path.join(__dirname, '../public/images', name);

Promise.all([
  sharp(image('pava-logo-hero.png')).webp({lossless:true}).toFile(image('pava-logo-hero.webp')),
  sharp(image('main/IMG_7329.webp')).resize({width:1280,withoutEnlargement:true})
    .webp({quality:88}).toFile(image('main/hero-mobile.webp'))
]).then(files => console.table(files.map(({width,height,size})=>({width,height,size}))))
  .catch(error=>{console.error(error);process.exitCode=1;});
