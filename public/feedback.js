const notifyUser = (() => {
  const notice = document.createElement('div');
  notice.className = 'notice';
  notice.setAttribute('role','status');
  notice.setAttribute('aria-atomic','true');
  document.body.append(notice);
  let timer, remaining, started;
  const dismiss=()=>{
    clearTimeout(timer);
    notice.replaceChildren();
    notice.classList.remove('error');
  };
  function resume(){
    clearTimeout(timer);
    started=Date.now();
    timer=setTimeout(dismiss,remaining);
  }
  notice.addEventListener('pointerenter',()=>{
    clearTimeout(timer);
    remaining=Math.max(1200,remaining-(Date.now()-started));
  });
  notice.addEventListener('pointerleave',resume);
  return (message,error=false) => {
    dismiss();
    // A native modal makes notices outside its subtree invisible to assistive technology.
    const dialog=document.querySelector('dialog[open]');
    const host=dialog||document.body;
    if(notice.parentElement!==host)host.append(notice);
    if(dialog)dialog.addEventListener('close',dismiss,{once:true});
    notice.setAttribute('role',error?'alert':'status');
    notice.classList.toggle('error',error);
    const text=document.createElement('span');
    text.textContent=message;
    notice.append(text);
    remaining=Math.max(error?8000:4500,text.textContent.length*70);
    resume();
  };
})();

function studioDialog(message, link=''){
  return new Promise(resolve=>{
    const dialog=document.createElement('dialog');
    dialog.className='studio-dialog';
    dialog.innerHTML='<form method="dialog"><h2 id="dialog-title"></h2><button value="cancel">'+(document.documentElement.lang==='en'?'Back':'Назад')+'</button> <button value="ok">'+(document.documentElement.lang==='en'?'Confirm':'Підтвердити')+'</button></form>';
    dialog.setAttribute('aria-labelledby','dialog-title');
    const title=dialog.querySelector('h2');
    title.textContent=message;
    if(link){
      const input=document.createElement('input');
      input.readOnly=true;
      input.value=link;
      input.setAttribute('aria-label',message);
      input.onclick=()=>input.select();
      title.after(input);
      dialog.querySelector('[value=ok]').remove();
    }
    dialog.onclose=()=>{resolve(dialog.returnValue==='ok');dialog.remove();};
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector('input')?.select();
  });
}
