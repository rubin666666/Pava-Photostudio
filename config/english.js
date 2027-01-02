const strings = require('./en.json');

// Translate the shared template before serving it, including accessible names.
module.exports = (html,base) => html
  .replace('<html lang="uk">','<html lang="en">')
  .replace('class="nav-brand" href="./"','class="nav-brand" href="/en"')
  .replace('href="/en" class="language-switch" lang="en" aria-label="EN · English">EN','href="/" class="language-switch" lang="uk" aria-label="UA · Українська">UA')
  .replaceAll('href="/ideas"', 'href="/en/ideas"')
  .replaceAll('href="/rules"', 'href="/en/rules"')
  .replace(/<link rel="preload" [^>]*-cyrillic-wght-normal\.woff2" crossorigin>/g,'')
  .replace('/type/cormorant-figures.woff2','/type/cormorant-garamond-latin-wght-normal.woff2')
  .replace('content="uk_UA"', 'content="en_US"')
  .replace('rel="canonical" href="'+base+'/"','rel="canonical" href="'+base+'/en"')
  .replace('property="og:url" content="'+base+'/"','property="og:url" content="'+base+'/en"')
  .replace('"url": "'+base+'/"','"url": "'+base+'/en"')
  .replace(/"(description|streetAddress|addressLocality|name)": "([^"]+)"/g,
    (_,key,value)=>JSON.stringify(key)+': '+JSON.stringify(strings[value]??value))
  .replace(/(aria-label|alt|placeholder|content|title)="([^"]+)"/g,
    (match,key,value)=>Object.hasOwn(strings,value)?key+'="'+strings[value]+'"':match)
  .replace(/>([^<>]+)</g,(match,text)=>{
    const key=text.trim();
    return Object.hasOwn(strings,key)?'>'+text.replace(key,strings[key])+'<':match;
  });
