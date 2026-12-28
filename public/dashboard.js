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
