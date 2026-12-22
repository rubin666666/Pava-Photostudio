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
    if(data.reviews===null){
      const page=await (await fetch('/')).text();
      const root=new DOMParser().parseFromString(page,'text/html');
      root.querySelectorAll('.review-card').forEach(el=>addQuote({name:el.querySelector('strong').textContent,text:el.querySelector('p').textContent}));
    }else data.reviews.forEach(addQuote);
    get('media-list').replaceChildren(...data.media.map(item=>{
      const row=document.createElement('p'),remove=document.createElement('button');
      row.textContent=item.caption+' ';
      remove.textContent='Видалити';
      remove.onclick=async()=>{if(await studioDialog('Видалити файл?'))action(async()=>{
        await adminFetch('/api/admin/media/'+item.file,{method:'DELETE'});row.remove();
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
