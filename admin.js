const $=s=>document.querySelector(s),C={RED:'#e53935',GREEN:'#2e9e4f',YELLOW:'#fbc02d',BLUE:'#1e88e5',WHITE:'#ffffff'};
const post=async(u,b)=>{const r=await fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b||{})});return{ok:r.ok,d:await r.json()}};
$('#cards').innerHTML=Object.keys(C).map(k=>`<div class="stat" style="--c:${C[k]}"><small>${k}</small><b id="c-${k}">0</b></div>`).join('');
const view=on=>{$('#login').hidden=on;$('#dash').hidden=!on},cell=(tr,v)=>{const td=document.createElement('td');td.textContent=v;tr.append(td);return td};
let sig='';
async function load(){const p=new URLSearchParams({q:$('#q').value,colour:$('#cf').value,vol:$('#vf').value});
  const [r,vr]=await Promise.all([fetch('/api/admin/list?'+p),fetch('/api/admin/volunteers')]);
  if(r.status===401||vr.status===401){view(false);return}
  const d=await r.json(),vs=(await vr.json()).volunteers;view(true);
  $('#tot').textContent=d.stats.total;Object.keys(C).forEach(k=>$('#c-'+k).textContent=d.stats[k]);
  if(document.activeElement!==$('#sa'))$('#sa').value=d.seniorAge;
  const s=vs.map(v=>v.id+v.name).join();if(s!==sig){sig=s;const cur=$('#vf').value;$('#vf').replaceChildren(new Option('All volunteers',''),...vs.map(v=>new Option(v.name,v.id)));$('#vf').value=cur}
  $('#vt').replaceChildren(...vs.map(v=>{const tr=document.createElement('tr');cell(tr,v.name);cell(tr,v.phone);cell(tr,v.n);cell(tr,v.active?'Active':'Disabled');
    const td=cell(tr,'');td.className='noprint';
    const b2=document.createElement('button');b2.textContent=v.active?'Disable':'Enable';
    b2.onclick=async()=>{await post(`/api/admin/volunteers/${v.id}/active`,{active:!v.active});load()};td.append(b2);return tr}));
  $('#tb').replaceChildren(...d.rows.map((r,i)=>{const tr=document.createElement('tr');[i+1,r.name,r.age,r.phone,r.place,r.colour,r.volunteer_name?`${r.volunteer_name} (#${r.volunteer_id})`:'-',new Date(r.created_at).toLocaleString('en-IN')].forEach(v=>cell(tr,v));return tr}));
  $('#cnt').textContent=d.rows.length+' shown'}
$('#lf').onsubmit=async e=>{e.preventDefault();const x=await post('/api/admin/login',{password:$('#pw').value});if(x.ok){$('#pw').value='';$('#le').textContent='';load()}else $('#le').textContent=x.d.error};
$('#lo').onclick=async()=>{await post('/api/admin/logout');view(false)};
$('#nv').onsubmit=async e=>{e.preventDefault();const x=await post('/api/admin/volunteers',Object.fromEntries(new FormData(e.target)));
  $('#vm').textContent=x.ok?'Volunteer added. Share the registered name and mobile number with them.':x.d.error;if(x.ok){e.target.reset();load()}};
$('#q').oninput=load;$('#cf').onchange=load;$('#vf').onchange=load;$('#pr').onclick=()=>print();
$('#sab').onclick=async()=>{const x=await post('/api/admin/settings',{seniorAge:$('#sa').value});$('#sm').textContent=x.ok?'Saved ✔':x.d.error};
load();setInterval(()=>{if(!$('#dash').hidden)load()},10000);
