const posts=[
  ['couple','0485','Фотосесія для двох у Дніпрі','Станьте поруч і спробуйте зробити три різні кадри, не сходячи з місця.',
    'Почніть із руху','Один дивиться в дзеркало, інший — на партнера. На наступному кадрі поміняйтеся ролями, а потім оберніться одне до одного. Передавайте пульт по черзі: ритм зйомки теж впливає на вираз обличчя.',
    'Спробуйте силуети','Виберіть червоний фон і одяг двох нейтральних відтінків. Станьте боком до дзеркала, залиште між обличчями трохи повітря й зніміть кілька кадрів, поступово наближаючись.'],
  ['family','3514','Сімейна фотосесія у Дніпрі','Як отримати живі сімейні портрети, навіть якщо дитині не хочеться позувати.',
    'Перший кадр — за дитиною','Нехай дитина вигадає рух, а дорослі повторять його. Наступного разу змініть ведучого. Збережіть і проміжні моменти: сміх після невдалої спроби часто стає найулюбленішим кадром.',
    'Зберіть образи разом','Розкладіть одяг усієї родини поруч ще вдома. Перевірте, чи не забирає яскравий напис усю увагу. Спробуйте теплий фон і світлий одяг. Дітям до 14 років потрібен супровід одного з батьків.'],
  ['pets','9506','Фотосесія з домашнім улюбленцем у Дніпрі','Як підготуватися до спільної зйомки й залишити тварині час звикнути до нового місця.',
    'Заздалегідь попередьте студію','Розкажіть, з ким плануєте прийти. Візьміть знайому іграшку, рушник для лап і залиште кілька хвилин на знайомство з простором. Не змушуйте улюбленця сидіти нерухомо.',
    'Опустіться на один рівень','Сядьте поруч і тримайте іграшку біля дзеркала. Зніміть спочатку спільний портрет, а потім момент, коли дивитеся одне на одного. На білому фоні добре видно силует тварини з темною шерстю.'],
  ['portrait','4463','Перша портретна фотосесія без фотографа в Дніпрі','Що робити з руками, куди дивитися й навіщо починати з простого кадру.',
    'Знайдіть опору','Сядьте на край стільця, покладіть одну руку на коліно, іншою тримайте пульт. Зробіть кадр на видиху. Тепер змініть лише положення плечей і порівняйте своє відображення.',
    'Змініть напрямок погляду','Зробіть серію з трьох портретів: прямо в дзеркало, трохи вбік, із заплющеними очима. Якщо не знаєте, що робити далі, поправте комір або волосся й натисніть кнопку посеред руху.'],
  ['movement','5978','Ідеї для динамічної фотосесії у Дніпрі','Як зняти рух за допомогою легкої тканини й одного повороту.',
    'Підготуйте простір','Приберіть зайві речі з кадру, візьміть легку сорочку чи хустку. Перевірте в дзеркалі, чи видно кінчики пальців, коли ви розводите руки. Почніть із повільного руху на місці.',
    'Спіймайте паузу','Підніміть край тканини. Зробіть кадр, коли вона тільки починає опускатися, а потім повторіть рух із поворотом плечей. На червоному фоні світла тканина чітко окреслює траєкторію.']
];
const english={
  couple:['Couples photography in Dnipro','Try three different portraits without moving your feet.',
    'Start with a gesture','Look in the mirror while your partner looks at you. Swap roles, then face each other. Take turns with the remote and notice how the rhythm changes your expressions.',
    'Try silhouettes','Choose two neutral outfits against red. Stand sideways to the mirror with a little space between your faces. Take a few shots as you move closer.'],
  family:['Family portraits in Dnipro','How to take natural portraits when the kids don’t want to pose.',
    'Let the kids lead','Ask your child to invent a movement and have the grown-ups copy it. Take turns leading. Keep the moments in between, too: a laugh after a missed attempt can make the best photo.',
    'Plan your outfits together','Lay out everyone’s clothes at home. Check for distracting logos. Try pale clothes against a warm backdrop. Children under 14 must be accompanied by a parent.'],
  pets:['Pet portraits in Dnipro','Give your pet time to get comfortable in the studio.',
    'Tell us in advance','Let us know who is coming. Bring a familiar toy and a towel for paws. Give your pet a few minutes to explore rather than asking them to sit still.',
    'Get on their level','Sit together and hold a toy near the mirror. First take a portrait together, then look at each other. White works well for pets with dark fur.'],
  portrait:['Your first self-portrait session in Dnipro','Where to look, what to do with your hands and how to begin.',
    'Find support','Sit on the edge of a chair. Rest one hand on your knee and hold the remote in the other. Press as you exhale. Shift just your shoulders and compare the reflection.',
    'Change your gaze','Take three portraits: looking into the mirror, looking slightly away and with your eyes closed. Adjust your collar or hair and take a shot halfway through the movement.'],
  movement:['Movement photography in Dnipro','Capture motion with a piece of light fabric and one turn.',
    'Make space','Clear the frame and pick up a scarf or light shirt. Check in the mirror that your fingertips are visible when you stretch out your arms. Start slowly.',
    'Catch the pause','Lift the fabric and take a shot just as it begins to fall. Repeat with a turn of the shoulders. Light fabric against red makes the movement easy to see.']
};
const articles=['/ideas',...posts.map(p=>'/ideas/'+p[0])];
const paths=['/','/en',...articles,...articles.map(url=>'/en'+url)];
const photo=(id,alt)=>'<img src="/photo/640/IMG_'+id+'.webp" alt="'+alt+'" loading="lazy">';
function render(url,base){
    const en=url.startsWith('/en/');
    const route=en?url.slice(3):url;
    const home=en?'/en':'/';
    const list=en?posts.map(([slug,id])=>[slug,id,...english[slug]]):posts;
    const post=list.find(p=>route==='/ideas/'+p[0]);
    const title=post?.[2]||(en?'Photo session ideas in Dnipro':'Ідеї для фотосесії у Дніпрі');
    const description=post?.[3]||(en?'Tips from PAVA on poses, outfits, lighting and backdrops.':'Практичні поради від PAVA: образи, пози, світло та фони для фотосесії без фотографа.');
    const id=post?.[1]||'4103';
    const ideas=en?'/en/ideas':'/ideas';
    const cards=list.filter(p=>p!==post).map(([slug,image,heading,lead])=>`<a class="story-card arrow-right" href="${ideas}/${slug}">${photo(image,'')}<h3>${heading}</h3><p>${lead}</p>${en?'Read':'Читати'}</a>`).join('');
    return `<!doctype html><html lang="${en?'en':'uk'}"><head>
      <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
      <title>${title} | PAVA</title><meta name="description" content="${description}">
      <link rel="canonical" href="${base+url}"><meta property="og:title" content="${title}">
      <meta property="og:url" content="${base+url}"><meta property="og:description" content="${description}">
      <meta property="og:type" content="${post?'article':'website'}"><meta property="og:site_name" content="PAVA Photostudio">
      <meta property="og:image" content="${base}/preview.jpg?photo=IMG_${id}.webp">
      <meta property="og:locale" content="${en?'en_US':'uk_UA'}">
      <meta property="og:image:alt" content="${en?'Portrait at PAVA Photostudio':'Фотосесія у PAVA · '+title}">
      <meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
      <meta name="twitter:card" content="summary_large_image">
      <link rel="alternate" hreflang="uk" href="${base+route}"><link rel="alternate" hreflang="en" href="${base}/en${route}">
      <link rel="alternate" hreflang="x-default" href="${base+route}">
      <meta name="theme-color" content="#111214"><script src="/theme.js"></script>
      <link rel="manifest" href="/site.webmanifest">
      <link rel="stylesheet" href="/fonts/manrope/index.css">
      <link rel="stylesheet" href="/fonts/cormorant-garamond/index.css">
      <link rel="stylesheet" href="/legacy.css?v=8"><link rel="stylesheet" href="/styles.css?v=76">
      <link rel="stylesheet" href="/journal.css"><link rel="stylesheet" href="/theme.css"><script src="/experience.js" defer></script>
    </head><body class="journal-page">
      <nav class="journal-nav"><a href="${home}"><img src="/images/logo-white.png" alt="PAVA"></a>
        <a href="${en?route:'/en'+route}" lang="${en?'uk':'en'}">${en?'UA':'EN'}</a>
        <a href="${ideas}">${en?'Ideas':'Ідеї'}</a><a href="${home}#quiz">${en?'Find a session':'Підібрати зйомку'}</a>
        <a class="arrow-ne" href="${home}#gallery">${en?'Gallery':'Галерея'}</a></nav>
      <main><article>
        <div class="story-lead"><div><p class="intro-kicker">PAVA / ${en?'JOURNAL':'ЖУРНАЛ'}</p>
        <h1>${title}</h1><p>${description}</p>
        <a class="pill arrow-down" href="${home}#atelier">${en?'Try different backdrops':'Спробувати різні фони'}</a></div>${photo(id,title)}</div>
        ${post?`<div class="prose"><h2>${post[4]}</h2><p>${post[5]}</p><h2>${post[6]}</h2><p>${post[7]}</p><a class="arrow-right" href="${home}#pricing">${en?'Studio prices':'Тарифи студії'}</a></div>`:''}
      </article>
      <h2>${post?(en?'More ideas':'Ще ідеї'):(en?'Where to start':'З чого почати')}</h2><div class="story-grid">${cards}</div>
      </main></body></html>`;
}
function journal(app,base){
  app.get(paths.slice(2),(req,res)=>{
    res.type('html').send(render(req.path.replace(/\/$/,''),base));
  });
  app.get('/sitemap.xml',(_,res)=>{
    if(!base)return res.sendStatus(404);
    const pages=[...paths,'/rules','/en/rules'];
    res.type('xml').send('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+pages.map(p=>'<url><loc>'+base+p+'</loc></url>').join('')+'</urlset>');
  });
}
module.exports=journal;
module.exports.render=render;
module.exports.routes=paths.slice(2);
