const get=id=>document.getElementById(id);
const feedback=get('editor-status');
const preview=get('preview-dialog');
for(const mode of ['desktop','mobile']){
  get(mode+'-preview').onclick=()=>{
    const frame=document.createElement('iframe');
    frame.title='Сайт PAVA';
    frame.style.width=mode==='desktop'?'1366px':'390px';
    frame.src='/?preview=1';
    get('preview-window').replaceChildren(frame);
    preview.showModal();
  };
}
preview.onclose=()=>get('preview-window').replaceChildren();
const undo=get('undo-edit');
async function readEdit(key){
  if(key==='announcement'){
    const {promo}=await adminFetch('/api/admin/activity');
    return {message:promo?.message||'',until:promo?.until_day||''};
  }
  const {prices,discounts,reviews,order}=await adminFetch('/api/studio');
  return key==='studio'?{prices,discounts,reviews}:{order};
}
let saving=false;
function saveEdit(key,payload,label){
  if(saving)return;
  action(async()=>{
    saving=true;
    try{
      const put=data=>adminFetch('/api/admin/'+key,{method:'PUT',body:JSON.stringify(data)});
      const previous=await readEdit(key);
      await put(payload);
      undo.hidden=true;
      const saved=await readEdit(key);
      undo.textContent='Скасувати: '+label;
      undo.hidden=JSON.stringify(saved)===JSON.stringify(previous);
      undo.onclick=async()=>{
        if(saving||!await studioDialog('Повернути попередні дані: '+label+'? Незбережені правки у формах буде втрачено.'))return;
        action(async()=>{
          saving=true;
          try{
            if(JSON.stringify(await readEdit(key))!==JSON.stringify(saved))throw Error('Дані вже змінилися. Оновіть сторінку.');
            await put(previous);
            undo.hidden=true;
            await loadEditor();
          }finally{saving=false;}
        });
      };
      await loadActivity(false);
    }finally{saving=false;}
  });
}
async function action(fn){
  feedback.textContent='Зачекайте…';
  try{await fn();feedback.textContent='Готово';notifyUser('Зміни збережено');}
  catch(error){feedback.textContent=error.message;notifyUser(error.message,true);}
}
function addQuote(data={name:'',text:''}){
  const row=document.createElement('div');
  row.innerHTML='<input aria-label="Автор" required maxlength="70" placeholder="Автор"><textarea aria-label="Відгук" required maxlength="600"></textarea><button type="button">Прибрати</button>';
  row.children[0].value=data.name;row.children[1].value=data.text;
  row.lastChild.onclick=()=>row.remove();
  get('quotes').append(row);
}
get('add-quote').onclick=()=>{
  if(get('quotes').childElementCount>=24)return notifyUser('Максимум 24 відгуки.',true);
  addQuote();
};
window.loadEditor=async(mediaOnly=false)=>{
  try{
    const [stats,data]=await Promise.all([adminFetch('/api/admin/stats'),adminFetch('/api/studio')]);
    loadActivity(!mediaOnly);
    get('metrics').textContent='Перегляди: '+stats.views;
    const page=await fetch('/');
    if(!page.ok)throw Error('Не вдалося відкрити сторінку студії.');
    const root=new DOMParser().parseFromString(await page.text(),'text/html');
    if(mediaOnly)data.order=[...get('photo-sort').children].map(item=>item.dataset.file);
    showOrder(root,data);
    if(!mediaOnly){
      const labels=['30 хв, грн','60 хв, грн','90 хв, грн','120 хв, грн','Повторний візит, %','День народження, %','Військові, %'];
      get('amounts').replaceChildren(...data.prices.concat(data.discounts).map((value,i)=>{
        const field=document.createElement('label');
        field.textContent=labels[i];
        const input=document.createElement('input');
        input.type='number';input.min=1;input.max=i<4?100000:99;input.value=value;input.required=true;
        field.append(input);return field;
      }));
      get('quotes').replaceChildren();
      if(data.reviews===null){
        root.querySelectorAll('.review-card').forEach(el=>addQuote({name:el.querySelector('strong').textContent,text:el.querySelector('p').textContent}));
      }else data.reviews.forEach(addQuote);
    }
    get('media-list').replaceChildren(...data.media.map(item=>{
      const row=document.createElement('p'),remove=document.createElement('button');
      const section={gallery:'Галерея',tour:'Відеоогляд',props:'Реквізит',entrance:'Вхід і маршрут'};
      row.textContent=section[item.kind]+' · '+item.caption+' ';
      if(item.kind!=='tour'){
        const thumb=new Image(64,80);
        thumb.alt='';thumb.loading='lazy';thumb.src='/thumb/'+item.file;
        row.prepend(thumb);
      }
      remove.textContent='Видалити';
      remove.onclick=async()=>{if(await studioDialog('Видалити файл?'))action(async()=>{
        await adminFetch('/api/admin/media/'+item.file,{method:'DELETE'});row.remove();
        get('photo-sort').querySelector('[data-file="'+item.file+'"]')?.remove();
        await loadActivity(false);
      });};
      row.append(remove);return row;
    }));
  }catch(err){feedback.textContent=err.message;}
};
get('editor').onsubmit=e=>{
  e.preventDefault();
  const values=[...get('amounts').querySelectorAll('input')].map(i=>i.valueAsNumber);
  const reviews=[...get('quotes').children].map(row=>({name:row.children[0].value,text:row.children[1].value}));
  saveEdit('studio',{prices:values.slice(0,4),discounts:values.slice(4),reviews},'тарифи й відгуки');
};
const upload=get('upload');
function chooseMedia(){
  const kind=upload.elements.kind.value;
  get('file').accept=kind==='tour'?'video/mp4':'image/jpeg,image/webp,image/png';
  for(const field of [upload.elements.tone,upload.elements.genre]){
    field.disabled=field.parentElement.hidden=kind!=='gallery';
  }
}
upload.elements.kind.onchange=chooseMedia;
chooseMedia();
upload.onsubmit=e=>{
  e.preventDefault();
  const form=e.currentTarget, files=Array.from(get('file').files);
  const query=new URLSearchParams(new FormData(form));
  action(async()=>{
    if(files.some(file=>file.size>40*1024*1024))throw Error('Максимум 40 МБ на файл');
    if(files.some(file=>query.get('kind')==='tour'?file.type!=='video/mp4':!['image/jpeg','image/png','image/webp'].includes(file.type)))throw Error('Формат файлу не відповідає розділу');
    form.querySelector('button').disabled=true;
    const failed=[];
    try{
      for(const [i,file] of files.entries()){
        get('upload-progress').textContent=(i+1)+' / '+files.length+' · '+file.name;
        try{
          await adminFetch('/api/admin/media?'+query,{method:'POST',headers:{'Content-Type':file.type},body:file});
        }catch(err){failed.push(file.name+': '+err.message);}
      }
      if(!failed.length){form.reset();chooseMedia();}
      else if(failed.length<files.length)get('file').value='';
      if(failed.length<files.length)await loadEditor(true);
      get('upload-progress').textContent='Опубліковано: '+(files.length-failed.length)+' / '+files.length;
      if(failed.length)throw Error('Не завантажено: '+failed.join('; '));
    }finally{form.querySelector('button').disabled=false;}
  });
};
if(!content.hidden)loadEditor();

async function loadActivity(refreshAnnouncement=true){
  try{
    const {counts,history,promo}=await adminFetch('/api/admin/activity');
    const names={ideas:'Журнал',english:'Англійська версія',quiz:'Завершені тести',gallery:'Переходи до галереї',contact:'Контакти',
      'telegram-booking':'Telegram · запит на зйомку','telegram-gift':'Telegram · сертифікат',
      'telegram-contact':'Telegram · контакт','script-error':'Помилки сценаріїв','image-error':'Помилки зображень'};
    const rows=Object.entries(names).map(([key,label])=>[label,counts.find(c=>c.event===key)?.total||0]);
    get('site-counts').replaceChildren(...rows.map(([name,total])=>{
      const p=document.createElement('p');p.textContent=name+' · '+total;return p;
    }));
    get('report').onclick=()=>{
      const csv='\uFEFFПодія;Кількість\r\n'+rows.map(row=>row.join(';')).join('\r\n');
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
      a.download='pava-events.csv';a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),5000);
    };
    const search=get('find-action');
    search.oninput=()=>{
      const items=history.map(h=>h.created+' UTC · '+h.action).filter(text=>text.toLowerCase().includes(search.value.toLowerCase()));
      get('audit-list').replaceChildren(...items.map(text=>{
        const li=document.createElement('li');li.textContent=text;return li;
      }));
      if(!items.length)get('audit-list').textContent='Немає записів';
    };
    search.oninput();
    if(!refreshAnnouncement)return;
    const announcement=get('announcement-form');
    announcement.elements.message.value=promo?.message||'';
    announcement.elements.until.value=promo?.until_day||'';
    announcement.oninput=()=>{
      const text=announcement.elements.message.value.trim();
      get('announcement-preview').textContent=text;
      announcement.elements.until.required=Boolean(text);
    };
    announcement.oninput();
    announcement.onsubmit=e=>{
      e.preventDefault();
      saveEdit('announcement',Object.fromEntries(new FormData(announcement)),'оголошення');
    };
  }catch(error){notifyUser(error.message,true);}
}
