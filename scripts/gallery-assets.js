// Offline build only. The deployed site needs neither Git nor the source photos.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const sharp = require('sharp');

const root = path.resolve(__dirname, '..');
const folder = 'public/images/gallery';
const sources = path.join(root, 'assets/originals/gallery');
const output = path.join(root, 'public/images/viewer');
const revision = 'ead2a3a811dfda634e3b2da2cc86fae1ccb6fd45';
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const files = fs.readdirSync(path.join(root, folder));
const originals = fs.readdirSync(sources);
const archived = git('ls-tree', '-r', '--name-only', revision, folder).toString().split('\n');
const portraits = ['9679.JPG','8421.PNG','9680.JPG','8423.PNG'];

function original(id) {
  const portrait=portraits.find(file=>'IMG_'+path.parse(file).name===id);
  if(portrait && process.argv[2] && !process.argv[2].startsWith('--'))return path.join(process.argv[2],'IMG_'+portrait);
  if(portrait)return path.join(root,'public/images/main',id==='IMG_9679'?'hero-9679-hd.webp':id+'.webp');
  const matches = name => path.parse(name).name === id && /\.(jpe?g|png)$/i.test(name);
  const local = originals.find(matches);
  if (local) return path.join(sources, local);
  const historical = archived.find(matches);
  if (historical) return git('show', revision + ':' + historical);
  // Use the existing 1500 × 2000 conversion when HEIC is unavailable in Sharp.
  if (id === 'IMG_4323-2') return path.join(root, folder, id + '.webp');
  throw new Error('Missing original: ' + id);
}

async function build() {
  fs.mkdirSync(output, { recursive: true });
  const recent=portraits.map(file=>'IMG_'+path.parse(file).name+'.webp');
  const targets=process.argv.includes('--portraits-only')?recent:files.filter(name=>/^IMG_[\d-]+\.webp$/.test(name));
  for (const file of targets) {
    const id = path.parse(file).name;
    if(recent.includes(file)){
      await sharp(original(id)).rotate().resize({width:1200,withoutEnlargement:true})
        .webp({quality:86}).toFile(path.join(root,folder,file));
    }
    const frame = sharp(original(id)).rotate().resize({ width: 1920, withoutEnlargement: true });
    const avif = await frame.clone().avif({ quality: 60, effort: 3 }).toFile(path.join(output, id + '.avif'));
    const webp = await frame.webp({ quality: 88, smartSubsample: true }).toFile(path.join(output, file));
    console.log(id, avif.width, avif.height, avif.size, webp.size);
  }
}

build().catch(error => { console.error(error); process.exitCode = 1; });
