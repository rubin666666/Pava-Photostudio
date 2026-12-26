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
const paths=['/','/en','/ideas',...posts.map(p=>'/ideas/'+p[0])];
const photo=(id,alt)=>'<img src="/photo/640/IMG_'+id+'.webp" alt="'+alt+'" loading="lazy">';
function journal(app,base){
  app.get(paths.slice(1),async(req,res)=>{
    const url=req.path.replace(/\/$/,'');
    const post=posts.find(p=>url==='/ideas/'+p[0]);
    const en=url==='/en';
    const title=en?'Self-portrait studio in Dnipro':post?.[2]||'Ідеї для фотосесії у Дніпрі';
    const description=en?'A private photo studio in Dnipro. Just you, a mirror and a remote shutter.':post?.[3]||'Практичні поради від PAVA: образи, пози, світло та фони для фотосесії без фотографа.';
    const id=post?.[1]||'4103';
    const cards=posts.filter(p=>p!==post).map(([slug,image,heading,lead])=>`<a class="story-card" href="/ideas/${slug}">${photo(image,'')}<h3>${heading}</h3><p>${lead}</p>Читати →</a>`).join('');
    const prices=en?(await app.locals.catalog()).packages:[];
    res.type('html').send(`<!doctype html><html lang="${en?'en':'uk'}"><head>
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
      ${en?'<link rel="alternate" hreflang="uk" href="'+base+'/"><link rel="alternate" hreflang="en" href="'+base+'/en">':''}
      <meta name="theme-color" content="#101113"><script src="/theme.js"></script>
      <link rel="manifest" href="/site.webmanifest"><link rel="stylesheet" href="/styles.css?v=75">
      <link rel="stylesheet" href="/journal.css"><link rel="stylesheet" href="/theme.css"><script src="/experience.js" defer></script>
    </head><body class="journal-page">
      <nav class="journal-nav"><a href="/"><img src="/images/logo-white.png" alt="PAVA"></a>
        ${en?'<a href="/">Українська</a>':'<a href="/ideas">Ідеї</a><a href="/#quiz">Підібрати зйомку</a>'}
        <a href="/#gallery">${en?'Gallery (UA)':'Галерея'} ↗</a></nav>
      <main><article>
        <div class="story-lead"><div><p class="intro-kicker">PAVA / ${en?'DNIPRO':'ЖУРНАЛ'}</p>
        <h1>${title}</h1><p>${description}</p>
        <a class="pill" href="${en?'#prices':'/#atelier'}">${en?'Explore session lengths':'Спробувати різні фони'} ↓</a></div>${photo(id,title)}</div>
        ${post?'<div class="prose"><h2>'+post[4]+'</h2><p>'+post[5]+'</p><h2>'+post[6]+'</h2><p>'+post[7]+'</p><a href="/#pricing">Тарифи студії →</a></div>':''}
      </article>
      ${en?`<h2>How it works</h2><p>The camera sits behind a mirror. Look at your reflection, play your own music and use the remote to take as many photos as you like. You get a private link to all your unretouched images within 24 hours.</p>
      <h2 id="prices">Session prices</h2><div class="story-grid">${prices.map(p=>'<div class="story-card"><h3>'+p.durationMinutes+' minutes</h3>'+p.priceUah+' UAH</div>').join('')}</div>
      <h2>Four backdrops</h2><div class="story-grid">${['White','Black','Red','Brown'].map((name,i)=>'<div class="story-card">'+photo(['4106','4463','5978','1298'][i],name+' backdrop')+name+'</div>').join('')}</div>
      <h2>Before your visit</h2><p>Bring clean, dry shoes and tape the soles for the paper backdrop. Tell the studio in advance if you plan to bring a pet. Children under 14 must be accompanied by a parent. For groups of more than four, each additional person costs 149 UAH. Children under three are free.</p>
      <p>Full prepayment is required. You can reschedule at least 10 hours in advance. For cancellations less than 24 hours before the session, 50% of the prepayment is refunded.</p>
      <h2>Find PAVA</h2><p>16 Queen Elizabeth II Street, Dnipro · Open daily 09:00–21:00, Kyiv time</p>
      <a class="pill" href="tel:+380688961808">+38 (068) 896-18-08</a> <a class="pill" href="https://t.me/pavaphoto">Telegram</a> <a class="pill" href="/#pricing">Main site and booking (Ukrainian) →</a>`:
      '<h2>'+(post?'Ще ідеї':'З чого почати')+'</h2><div class="story-grid">'+cards+'</div>'}
      </main></body></html>`);
  });
  app.get('/sitemap.xml',(_,res)=>{
    if(!base)return res.sendStatus(404);
    res.type('xml').send('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+paths.map(p=>'<url><loc>'+base+p+'</loc></url>').join('')+'</urlset>');
  });
}
module.exports=journal;
