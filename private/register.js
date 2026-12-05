const C={RED:'#e53935',GREEN:'#2e9e4f',YELLOW:'#fbc02d',BLUE:'#1e88e5',WHITE:'#ffffff'},$=s=>document.querySelector(s);let sa=60,mine=0;
Object.keys(C).forEach(k=>{
  const d=document.createElement('div');d.className='stat';d.style.setProperty('--c',C[k]);d.innerHTML=`<small>${k}</small><b id="s-${k}">0</b>`;$('#cards').append(d);
  const r=document.createElement('div');r.className='bar';r.innerHTML=`<span>${k}</span><i><u id="b-${k}"></u></i>`;r.querySelector('u').style.background=C[k];$('#chart').append(r);
  const l=document.createElement('label');l.className='pick';l.id='p-'+k;l.style.setProperty('--c',C[k]);l.innerHTML=`<input type="radio" name="colour" value="${k}"><span>${k}</span>${k==='WHITE'?'<em></em>':''}`;$('#pick').append(l)});
function show(s){$('#t-total').textContent=s.total;Object.keys(C).forEach(k=>{$('#s-'+k).textContent=s[k];$('#b-'+k).style.width=(s.total?s[k]/s.total*100:0)+'%'})}
new EventSource('/api/events').onmessage=e=>show(JSON.parse(e.data));
setInterval(()=>fetch('/api/stats').then(r=>r.json()).then(show).catch(()=>{}),15000);
const f=$('#f'),w=$('#p-WHITE'),wi=w.querySelector('input');
function elig(){const a=+f.elements.age.value,ok=a>=sa;w.classList.toggle('off',!ok);wi.disabled=!ok;if(!ok)wi.checked=false}
fetch('/api/me').then(r=>r.ok?r.json():Promise.reject()).then(c=>{sa=c.seniorAge;mine=c.mine;$('#vn').textContent=c.name;$('#mine').textContent=mine;w.querySelector('em').textContent=`Senior citizens only (${sa}+)`;elig()}).catch(()=>location.href='/');
f.elements.age.oninput=elig;elig();
f.onsubmit=async e=>{e.preventDefault();const err=$('#err');err.textContent='';
  const d=Object.fromEntries(new FormData(f)),ph=(d.phone||'').replace(/[\s-]/g,'').replace(/^(\+91|91|0)(?=\d{10}$)/,'');
  const m=!d.name.trim()?'Please enter your name.':!(d.age>=1&&d.age<=120)?'Enter a valid age (1-120).':!/^[6-9]\d{9}$/.test(ph)?'Enter a valid 10-digit Indian mobile number.':!d.place.trim()?'Please enter your place of living.':!d.colour?'Please select your colour.':'';
  if(m){err.textContent=m;return}
  $('#go').disabled=true;
  try{const r=await fetch('/api/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}),j=await r.json();
    if(r.status===401)location.href='/';else if(!r.ok)err.textContent=j.error;else{$('#ok-name').textContent=j.name;const c=$('#ok-col');c.textContent=j.colour;c.style.background=C[j.colour];c.style.color=['WHITE','YELLOW'].includes(j.colour)?'#222':'#fff';$('#ok').hidden=false;$('#mine').textContent=++mine;f.reset();elig()}
  }catch{err.textContent='Network error. Please try again.'}
  $('#go').disabled=false};
$('#again').onclick=()=>{$('#ok').hidden=true;f.elements.name.focus()};
$('#lo').onclick=async()=>{await fetch('/api/volunteer/logout',{method:'POST'});location.href='/'};
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js');
