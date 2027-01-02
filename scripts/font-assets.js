// Regenerate the small variable fonts after upgrading Fontsource.
const fs = require('node:fs');
const path = require('node:path');
const subset = require('subset-font');
const output = path.join(__dirname, '../public/type');
const figures='0123456789 !"%&\'()*+,-./:;=?@[]_–—’‘“”«»…·×−©\u00a0';
const alphabets = {
  cyrillic: 'абвгґдеєжзиіїйклмнопрстуфхцчшщьюяёъыэ',
  latin: 'abcdefghijklmnopqrstuvwxyz'+figures+'ʼ•'
};

async function build(){
  fs.mkdirSync(output,{recursive:true});
  for (const family of ['manrope','cormorant-garamond']){
    const dir = path.dirname(require.resolve('@fontsource-variable/'+family+'/index.css'));
    fs.copyFileSync(path.join(dir,'LICENSE'),path.join(output,family+'-LICENSE.txt'));
    for (const [script,chars] of Object.entries(alphabets)){
      const file=family+'-'+script+'-wght-normal.woff2';
      const source=fs.readFileSync(path.join(dir,'files',file));
      const result=await subset(source,chars+chars.toUpperCase(),{targetFormat:'woff2'});
      fs.writeFileSync(path.join(output,file),result);
      console.log(file,source.length,'->',result.length);
      if(family==='cormorant-garamond' && script==='latin'){
        const symbols=await subset(source,figures,{targetFormat:'woff2'});
        fs.writeFileSync(path.join(output,'cormorant-figures.woff2'),symbols);
        console.log('Heading figures:',symbols.length);
      }
    }
  }
}
build().catch(error=>{console.error(error);process.exitCode=1;});
