const period=document.getElementById('period');
const theme=document.getElementById('theme');
const sorter=document.getElementById('photo-sort');
function setTheme(light){
  document.body.classList.toggle('light',light);
  theme.textContent=light?'Темна тема':'Світла тема';
}
try{setTheme(localStorage.getItem('pava-theme')==='light');}catch{}
theme.onclick=()=>{
  setTheme(!document.body.classList.contains('light'));
  try{localStorage.setItem('pava-theme',document.body.classList.contains('light')?'light':'dark');}catch{}
};
period.value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Kyiv'}).format(new Date()).slice(0,7);
period.onchange=loadDashboard;
function showMetrics(stats){
  get('totals').replaceChildren(...Object.entries({Перегляди:stats.views,Записи:stats.orders,Оплачено:stats.paid}).map(([key,value])=>{
    const tile=document.createElement('div');
    const count=document.createElement('strong');
    count.textContent=value;
    tile.append(key,count);
    return tile;
  }));
}
async function loadDashboard(){
  const month=period.value;
  if(!month)return;
  try{
    const data=await adminFetch('/api/admin/dashboard?month='+encodeURIComponent(month));
    if(period.value!==month)return;
    const max=Math.max(1,...data.series.map(s=>s.total));
    const chart=get('chart');
    chart.replaceChildren();
    for(let n=29;n>=0;n--){
      const day=new Date(Date.parse(data.today)-n*86400000).toISOString().slice(0,10);
      const entry=data.series.find(s=>s.day===day);
      const bar=document.createElement('button');
      bar.type='button';
      bar.title=day+' · '+(entry?.total||0)+' записів · оплачено: '+(entry?.paid||0);
      bar.setAttribute('aria-label',bar.title);
      bar.style.setProperty('--level',((entry?.total||0)*100/max)+'%');
      bar.style.setProperty('--paid',((entry?.paid||0)*100/max)+'%');
      bar.onfocus=bar.onmouseenter=bar.onclick=()=>get('chart-info').textContent=bar.title;
      chart.append(bar);
    }
    chart.lastChild.onclick();
    const plans=get('plan-chart');
    plans.replaceChildren();
    for(const duration of ['30','60','90','120']){
      const count=data.plans.find(p=>p.id===duration)?.total||0;
      const row=document.createElement('div');
      const meter=document.createElement('progress');
      meter.max=Math.max(1,...data.plans.map(p=>p.total));meter.value=count;
      row.append(duration+' хв',meter,String(count));plans.append(row);
    }
    const grid=get('month-grid');
    grid.replaceChildren();
    for(const day of ['Пн','Вт','Ср','Чт','Пт','Сб','Нд']){
      const label=document.createElement('span');label.textContent=day;grid.append(label);
    }
    const [year,m]=month.split('-').map(Number);
    const time=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
    const states={paid:'оплачено',blocked:'блок',pending_payment:'резерв'};
    for(let n=1;n<=new Date(year,m,0).getDate();n++){
      const day=month+'-'+String(n).padStart(2,'0');
      const ranges=data.intervals.filter(r=>r.day===day);
      const cell=document.createElement('button');
      cell.type='button';cell.textContent=n;
      if(n===1)cell.style.gridColumnStart=(new Date(year,m-1,1).getDay()+6)%7+1;
      cell.classList.toggle('busy',ranges.length>0);
      cell.title=day+' · '+(ranges.map(r=>time(r.start)+'–'+time(r.finish)+' '+states[r.status]).join(' · ')||'немає записів і блокувань');
      cell.setAttribute('aria-label',cell.title);
      cell.onclick=()=>{
        get('day-info').textContent=cell.title;
        grid.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===cell)));
      };
      grid.append(cell);
      if(n===1||day===fromInput.value)cell.click();
    }
  }catch(err){notifyUser(err.message,true);}
}
function showOrder(root,data){
  const originals=[...root.querySelectorAll('#studio-gallery img')].map(img=>img.getAttribute('src').split('/').pop());
  const files=originals.concat(data.media.filter(m=>m.kind==='gallery').map(m=>m.file));
  const order=[...new Set(data.order.concat(files))].filter(f=>files.includes(f));
  let drag=null;
  sorter.replaceChildren(...order.map(file=>{
    const item=document.createElement('div');
    item.dataset.file=file;item.draggable=true;
    const img=new Image();img.loading='lazy';img.src='/thumb/'+file;img.alt=file;img.draggable=false;
    item.append(img);
    for(const dir of [-1,1]){
      const button=document.createElement('button');button.type='button';button.textContent=dir<0?'←':'→';
      button.setAttribute('aria-label',(dir<0?'Раніше: ':'Пізніше: ')+file);
      button.onclick=()=>{
        const target=dir<0?item.previousElementSibling:item.nextElementSibling;
        if(target){dir<0?target.before(item):target.after(item);button.focus();}
      };
      item.append(button);
    }
    item.ondragstart=e=>{drag=item;e.dataTransfer.setData('text/plain',file);};
    item.ondragover=e=>{if(drag)e.preventDefault();};
    item.ondrop=e=>{
      e.preventDefault();
      if(drag&&drag!==item){
        if(drag.compareDocumentPosition(item)&Node.DOCUMENT_POSITION_FOLLOWING)item.after(drag);
        else item.before(drag);
      }
      drag=null;
    };
    item.ondragend=()=>{drag=null;};
    return item;
  }));
}
document.getElementById('save-order').onclick=()=>saveEdit('gallery-order',{order:[...sorter.children].map(item=>item.dataset.file)},'порядок фото');
