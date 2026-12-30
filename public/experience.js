(() => {
  const slow=document.documentElement.classList.contains('light-effects');
  const $=s=>document.querySelector(s);
  const home=!!$('#quiz-panel');
  const previewOnly=document.documentElement.hasAttribute('data-preview');
  if(!previewOnly && 'serviceWorker' in navigator){
    window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}),{once:true});
  }
  // Send only fixed event names. Never collect paths, inputs or exception strings.
  const sent=new Set();
  function signal(name){
    if(previewOnly||window.self!==window.top||sent.has(name)||navigator.doNotTrack==='1')return;
    sent.add(name);
    fetch('/api/public-event/'+name,{method:'POST',keepalive:true,referrerPolicy:'no-referrer',credentials:'omit'}).catch(()=>{});
  }
  window.addEventListener('error',e=>signal(e.target instanceof HTMLImageElement?'image-error':'script-error'),true);
  window.addEventListener('unhandledrejection',()=>signal('script-error'));
  document.addEventListener('pava:telegram-booking',()=>signal('telegram-booking'));
  document.addEventListener('click',event=>{
    if(event.target.closest('#gift-order'))signal('telegram-gift');
    else if(event.target.closest('a[href^="https://t.me/pavaphoto"]'))signal('telegram-contact');
  });
  if(!home){signal('ideas');return;}
  if(pavaEnglish)signal('english');
  if(slow && !previewOnly)document.querySelectorAll('.intro-photo img').forEach(image=>{
    image.srcset='/photo/320/'+image.src.split('/').pop();
  });
  if(slow)document.querySelectorAll('#studio-gallery source').forEach(source=>{
    const id=source.nextElementSibling.getAttribute('src').split('/').pop();
    const compact='/photo/320/'+id;
    if(source.srcset!==compact)source.srcset=compact;
  });
  document.addEventListener('click',event=>{
    if(event.target.closest('a[href="#gallery"]'))signal('gallery');
    if(event.target.closest('#footer-contacts a'))signal('contact');
  });
  $('#quiz-window').addEventListener('pava:prepare',()=>{
    const questions=[
      [(pavaEnglish?'Who is the session for?':'Для кого зйомка?'),(pavaEnglish?'Just me':'Для мене'),(pavaEnglish?'Two of us':'Для двох'),(pavaEnglish?'Family':'Для родини'),(pavaEnglish?'With a pet':'З улюбленцем')],
      [(pavaEnglish?'What mood do you want?':'Який настрій ближчий?'),(pavaEnglish?'Calm':'Спокій'),(pavaEnglish?'Drama':'Драма'),(pavaEnglish?'Movement':'Рух')],
      [(pavaEnglish?'Which tones do you like?':'Які відтінки подобаються?'),(pavaEnglish?'Light':'Світлі'),(pavaEnglish?'Dark':'Темні'),(pavaEnglish?'Red':'Червоні'),(pavaEnglish?'Warm':'Теплі')],
      [(pavaEnglish?'How many looks?':'Скільки образів плануєш?'),(pavaEnglish?'One':'Один'),(pavaEnglish?'Two':'Два'),(pavaEnglish?'Three or more':'Три й більше')],
      [(pavaEnglish?'Have you done this before?':'Уже доводилось зніматися?'),(pavaEnglish?'First time':'Це вперше'),(pavaEnglish?'Yes':'Маю досвід')]
    ];
    const panel=$('#quiz-panel');
    const answers=[];
    const button=(label,action)=>{
      const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;return b;
    };
    function draw(focus){
      const index=answers.length;
      const title=document.createElement('h3');
      title.tabIndex=-1;
      panel.replaceChildren(title);
      if(index<questions.length){
        const [q,...opts]=questions[index];
        title.textContent=(index+1)+' / 5 · '+q;
        for(const [i,label] of opts.entries())panel.append(button(label,()=>{answers.push(i);draw(true);}));
      }else{
        const [who,mood,tone,looks,experience]=answers;
        const duration=Math.min(120,30+looks*30+(who>0?30:0)+(experience===0?30:0));
        const light=[(pavaEnglish?'soft':'м’яке'),(pavaEnglish?'high contrast':'контрастне'),(pavaEnglish?'side':'бічне')][mood];
        const names=[(pavaEnglish?'white':'білий'),(pavaEnglish?'black':'чорний'),(pavaEnglish?'red':'червоний'),(pavaEnglish?'brown':'коричневий')];
        title.textContent=duration+(pavaEnglish?' min · ':' хв · ')+names[tone]+(pavaEnglish?' backdrop · ':' фон · ')+light+(pavaEnglish?' lighting':' світло');
        const p=document.createElement('p');
        p.textContent=[(pavaEnglish?'Start with a portrait by the mirror.':'Почни з портрета біля дзеркала.'),(pavaEnglish?'Stand shoulder to shoulder and turn towards each other.':'Станьте плечем до плеча й поверніться одне до одного.'),(pavaEnglish?'Start with a game before the kids get tired.':'Почніть зі спільної гри, поки діти ще не втомилися.'),(pavaEnglish?'Bring a familiar toy and let us know about your pet.':'Візьми знайому іграшку й попередь студію про тварину.')][who]+' '+[(pavaEnglish?'Take your time getting comfortable with the camera.':'Дай собі час звикнути до камери.'),(pavaEnglish?'Leave a few minutes to improvise.':'Залиши кілька хвилин на імпровізацію.')][experience];
        panel.append(p);
        const sample=document.createElement('div');sample.className='samples';
        const ids=[['4103','0565','3514','9506'][who],['4037','4463','1184','1298'][tone],['0243','1488','5978'][mood]];
        for(const id of ids){
          const a=document.createElement('a');
          a.href='#photo=IMG_'+id+'.webp';
          const img=new Image();
          img.src='/photo/320/IMG_'+id+'.webp';
          img.alt=$('#studio-gallery img[src$="IMG_'+id+'.webp"]').alt;
          a.append(img);sample.append(a);
        }
        panel.append(sample,button((pavaEnglish?'Try again':'Спробувати ще раз'),()=>{answers.length=0;draw(true);}));
        signal('quiz');
      }
      if(index){
        const back=button(pavaEnglish?'Back':'Назад',()=>{answers.pop();draw(true);});
        back.classList.add('arrow-left');
        panel.append(back);
      }
      if(focus)title.focus();
    }
    draw(false);
  },{once:true});
})();
