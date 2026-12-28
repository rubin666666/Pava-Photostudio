const scheme=matchMedia('(prefers-color-scheme: light)');
function updateTheme(){
  let mode;
  try { mode=localStorage.getItem('pava-public-theme'); } catch {}
  document.documentElement.dataset.theme=mode==='light'||(mode==='auto'&&scheme.matches)?'light':'dark';
}
updateTheme();
scheme.addEventListener('change',updateTheme);
document.getElementById('retry').onclick=()=>location.reload();
