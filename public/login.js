const $=s=>document.querySelector(s);
fetch('/api/me').then(r=>{if(r.ok)location.replace('/register')});
$('#lf').onsubmit=async e=>{e.preventDefault();$('#le').textContent='';
  const r=await fetch('/api/volunteer/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});
  if(r.ok)location.href='/register';else $('#le').textContent=(await r.json()).error};
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js');
