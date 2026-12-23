const get=id=>document.getElementById(id);
const feedback=get('editor-status');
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
get('add-quote').onclick=()=>addQuote();
window.loadEditor=async()=>{
  try{
    const [stats,data]=await Promise.all([adminFetch('/api/admin/stats'),adminFetch('/api/studio')]);
    showMetrics(stats);
    loadActivity();
    loadDashboard();
    get('metrics').textContent='Перегляди: '+stats.views+' · Створено записів: '+stats.orders+' · Оплачено: '+stats.paid;
    const labels=['30 хв, грн','60 хв, грн','90 хв, грн','120 хв, грн','Повторний візит, %','День народження, %','Військові, %'];
    get('amounts').replaceChildren(...data.prices.concat(data.discounts).map((value,i)=>{
      const field=document.createElement('label');
      field.textContent=labels[i];
      const input=document.createElement('input');
      input.type='number';input.min=1;input.max=i<4?100000:99;input.value=value;input.required=true;
      field.append(input);return field;
    }));
    get('quotes').replaceChildren();
    const page=await (await fetch('/')).text();
    const root=new DOMParser().parseFromString(page,'text/html');
    showOrder(root,data);
    if(data.reviews===null){
      root.querySelectorAll('.review-card').forEach(el=>addQuote({name:el.querySelector('strong').textContent,text:el.querySelector('p').textContent}));
    }else data.reviews.forEach(addQuote);
    get('media-list').replaceChildren(...data.media.map(item=>{
      const row=document.createElement('p'),remove=document.createElement('button');
      row.textContent=item.caption+' ';
      remove.textContent='Видалити';
      remove.onclick=async()=>{if(await studioDialog('Видалити файл?'))action(async()=>{
        await adminFetch('/api/admin/media/'+item.file,{method:'DELETE'});row.remove();
        get('photo-sort').querySelector('[data-file="'+item.file+'"]')?.remove();
      });};
      row.append(remove);return row;
    }));
  }catch(err){feedback.textContent=err.message;}
};
get('editor').onsubmit=e=>{
  e.preventDefault();
  const values=[...get('amounts').querySelectorAll('input')].map(i=>i.valueAsNumber);
  const reviews=[...get('quotes').children].map(row=>({name:row.children[0].value,text:row.children[1].value}));
  action(()=>adminFetch('/api/admin/studio',{method:'PUT',body:JSON.stringify({prices:values.slice(0,4),discounts:values.slice(4),reviews})}));
};
get('issue').onclick=()=>action(async()=>{
  const result=await adminFetch('/api/admin/vouchers',{method:'POST',body:JSON.stringify({category:get('category').selectedIndex})});
  get('voucher').textContent=result.code;
});
get('upload').onsubmit=e=>{
  e.preventDefault();
  const form=e.currentTarget, file=get('file').files[0];
  action(async()=>{
    if(file.size>40*1024*1024)throw Error('Максимум 40 МБ');
    form.querySelector('button').disabled=true;
    try{
      await adminFetch('/api/admin/media?'+new URLSearchParams(new FormData(form)),{method:'POST',headers:{'Content-Type':file.type},body:file});
      form.reset();await loadEditor();
    }finally{form.querySelector('button').disabled=false;}
  });
};
if(!content.hidden)loadEditor();

async function loadActivity(){
  try{
    const {counts,history,promo}=await adminFetch('/api/admin/activity');
    const names={ideas:'Журнал',english:'Англійська версія',quiz:'Завершені тести',gallery:'Переходи до галереї',contact:'Контакти','script-error':'Помилки сценаріїв','image-error':'Помилки зображень'};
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
    const announcement=get('announcement-form');
    announcement.elements.message.value=promo?.message||'';
    announcement.elements.until.value=promo?.until_day||'';
    announcement.onsubmit=e=>{
      e.preventDefault();
      action(async()=>{
        await adminFetch('/api/admin/announcement',{method:'PUT',body:JSON.stringify(Object.fromEntries(new FormData(announcement)))});
        await loadActivity();
      });
    };
  }catch(error){notifyUser(error.message,true);}
}
