const express=require('express'),{Pool}=require('pg'),crypto=require('crypto'),helmet=require('helmet'),rl=require('express-rate-limit'),ExcelJS=require('exceljs'),path=require('path');
const {DATABASE_URL,ADMIN_PASSWORD,SESSION_SECRET,PORT=3000}=process.env,prod=process.env.NODE_ENV==='production'?'; Secure':'';
if(!DATABASE_URL||!ADMIN_PASSWORD||!SESSION_SECRET){console.error('Set DATABASE_URL, ADMIN_PASSWORD and SESSION_SECRET');process.exit(1)}
const pool=new Pool({connectionString:DATABASE_URL,ssl:/localhost|127\.0\.0\.1/.test(DATABASE_URL)?false:{rejectUnauthorized:false}});
const q=(t,p)=>pool.query(t,p),COLOURS=['RED','GREEN','YELLOW','BLUE','WHITE'],bad=(res,m,s=400)=>res.status(s).json({error:m});
const app=express();app.set('trust proxy',1);app.use(helmet());app.use(express.json({limit:'10kb'}));
const R=(m,p,...h)=>app[m](p,...h.map(f=>(a,b,c)=>Promise.resolve(f(a,b,c)).catch(e=>{console.error(e);bad(b,'Something went wrong. Please try again.',500)})));
// ---- crypto / sessions (signed HttpOnly cookies; 'adm' = admin, 'vol' = volunteer)
const sign=s=>crypto.createHmac('sha256',SESSION_SECRET).update(s).digest('hex');
const eq=(a,b)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&crypto.timingSafeEqual(x,y)};
const mk=(n,id,hrs)=>{const exp=Date.now()+hrs*36e5;return `${n}=${id}.${exp}.${sign(n+id+exp)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${hrs*3600}${prod}`};
const clr=n=>`${n}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${prod}`;
const rd=(req,n)=>{const m=((req.headers.cookie||'').match(new RegExp('(?:^|; )'+n+'=([^;]*)'))||[])[1],t=(m||'').match(/^(\d+)\.(\d+)\.([a-f0-9]+)$/);return t&&+t[2]>Date.now()&&eq(t[3],sign(n+t[1]+t[2]))?+t[1]:null};
const vol=async req=>{const id=rd(req,'vol');return id===null?null:(await q('select id,name from volunteers where id=$1 and active',[id])).rows[0]||null}; // re-checked in DB, so disabling a volunteer is instant
const vauth=async(req,res,next)=>(req.vol=await vol(req))?next():bad(res,'Please log in.',401);
const aauth=(req,res,next)=>rd(req,'adm')!==null?next():bad(res,'Unauthorized',401);
const any=async(req,res,next)=>rd(req,'adm')!==null||(req.vol=await vol(req))?next():bad(res,'Please log in.',401);
const phoneOf=s=>String(s||'').replace(/[\s-]/g,'').replace(/^(\+91|91|0)(?=\d{10}$)/,''),okPhone=p=>/^[6-9]\d{9}$/.test(p);
// ---- data helpers
const seniorAge=async()=>+(await q("select value from settings where key='senior_age'")).rows[0].value;
const stats=async()=>{const o={total:0};COLOURS.forEach(c=>o[c]=0);(await q('select colour,count(*)::int n from registrations group by colour')).rows.forEach(r=>{o[r.colour]=r.n;o.total+=r.n});return o};
const clients=new Set(),push=async()=>{try{const d=`data: ${JSON.stringify(await stats())}\n\n`;clients.forEach(c=>c.write(d))}catch(e){console.error(e)}};
setInterval(()=>clients.size&&push(),10000);
// ---- registration page: served only to logged-in volunteers
const page=f=>async(req,res)=>{if(!(await vol(req)))return res.redirect('/');res.set('Cache-Control','no-store');res.sendFile(path.join(__dirname,'private',f))};
R('get','/register',page('register.html'));R('get','/register.js',page('register.js'));
// ---- volunteer auth
const fails=new Map();
R('post','/api/volunteer/login',rl({windowMs:9e5,limit:30}),async(req,res)=>{
  const b=req.body||{},phone=phoneOf(b.phone),name=String(b.name||'').trim().replace(/\s+/g,' ').toLowerCase(),key=phone||'invalid',f=fails.get(key),live=f&&f.t>Date.now();
  if(live&&f.n>=5)return bad(res,'Too many attempts. Try again in 15 minutes.',429);
  const v=okPhone(phone)?(await q('select id,name,phone,active from volunteers where phone=$1',[phone])).rows[0]:null;
  if(!v||!v.active||v.name.toLowerCase()!==name){fails.set(key,{n:(live?f.n:0)+1,t:Date.now()+9e5});return bad(res,'Volunteer name or mobile number is incorrect, or account is disabled.',401)}
  fails.delete(key);res.setHeader('Set-Cookie',mk('vol',v.id,12));res.json({ok:true})});
R('post','/api/volunteer/logout',(_,res)=>{res.setHeader('Set-Cookie',clr('vol'));res.json({ok:true})});
R('get','/api/me',vauth,async(req,res)=>res.json({name:req.vol.name,id:req.vol.id,seniorAge:await seniorAge(),mine:(await q('select count(*)::int n from registrations where volunteer_id=$1',[req.vol.id])).rows[0].n}));
// ---- live stats (volunteers + admin only)
R('get','/api/stats',any,async(_,res)=>res.json(await stats()));
R('get','/api/events',any,async(req,res)=>{res.set({'Content-Type':'text/event-stream','Cache-Control':'no-cache',Connection:'keep-alive'});res.flushHeaders();res.write(`data: ${JSON.stringify(await stats())}\n\n`);clients.add(res);req.on('close',()=>clients.delete(res))});
// ---- register (volunteer only; same mobile may register any number of people)
R('post','/api/register',vauth,rl({windowMs:6e4,limit:60}),async(req,res)=>{
  const b=req.body||{},name=String(b.name||'').trim().replace(/\s+/g,' '),place=String(b.place||'').trim(),colour=String(b.colour||'').toUpperCase(),age=Number(b.age),phone=phoneOf(b.phone);
  if(name.length<2||name.length>60)return bad(res,'Please enter a valid name.');
  if(!Number.isInteger(age)||age<1||age>120)return bad(res,'Please enter a valid age (1-120).');
  if(!okPhone(phone))return bad(res,'Please enter a valid 10-digit Indian mobile number.');
  if(place.length<2||place.length>80)return bad(res,'Please enter the place of living.');
  if(!COLOURS.includes(colour))return bad(res,'Please select a colour.');
  const sa=await seniorAge();if(colour==='WHITE'&&age<sa)return bad(res,`WHITE is reserved for senior citizens (${sa}+ years).`);
  await q('insert into registrations(name,age,phone,place,colour,volunteer_id,volunteer_name) values($1,$2,$3,$4,$5,$6,$7)',[name,age,phone,place,colour,req.vol.id,req.vol.name]);
  res.json({ok:true,name,colour});push()});
// ---- admin auth
R('post','/api/admin/login',rl({windowMs:9e5,limit:10}),(req,res)=>{
  if(!eq(sign(String((req.body||{}).password||'')),sign(ADMIN_PASSWORD)))return bad(res,'Wrong password.',401);
  res.setHeader('Set-Cookie',mk('adm',1,8));res.json({ok:true})});
R('post','/api/admin/logout',(_,res)=>{res.setHeader('Set-Cookie',clr('adm'));res.json({ok:true})});
// ---- admin: registrations
const rows=async(qs)=>{const w=[],p=[],s=String(qs.q||'').slice(0,50);
  if(s){p.push('%'+s.replace(/[%_\\]/g,'\\$&')+'%');w.push(`(name ilike $${p.length} or phone like $${p.length})`)}
  if(COLOURS.includes(qs.colour)){p.push(qs.colour);w.push(`colour=$${p.length}`)}
  if(/^\d+$/.test(qs.vol||'')){p.push(+qs.vol);w.push(`volunteer_id=$${p.length}`)}
  return (await q(`select id,name,age,phone,place,colour,volunteer_id,volunteer_name,created_at from registrations ${w.length?'where '+w.join(' and '):''} order by created_at desc,id desc`,p)).rows};
const ist=d=>new Date(d).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}),safe=v=>{v=String(v);return /^[=+\-@\t\r]/.test(v)?"'"+v:v};
const HEAD=['S.No','Name','Age','Contact Number','Place of Living','Colour','Volunteer','Volunteer ID','Registered At (IST)'],line=(r,i)=>[i+1,r.name,r.age,r.phone,r.place,r.colour,r.volunteer_name||'',r.volunteer_id||'',ist(r.created_at)];
R('get','/api/admin/list',aauth,async(req,res)=>res.json({rows:await rows(req.query),stats:await stats(),seniorAge:await seniorAge()}));
R('get','/api/admin/export.csv',aauth,async(_,res)=>{const c=v=>`"${safe(v).replace(/"/g,'""')}"`;
  res.set({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="registrations.csv"'});
  res.send('\uFEFF'+[HEAD.join(','),...(await rows({})).map((r,i)=>line(r,i).map(c).join(','))].join('\r\n'))});
R('get','/api/admin/export.xlsx',aauth,async(_,res)=>{const wb=new ExcelJS.Workbook(),ws=wb.addWorksheet('Registrations');
  ws.columns=HEAD.map(header=>({header,width:Math.max(10,header.length+4)}));ws.getRow(1).font={bold:true};
  (await rows({})).forEach((r,i)=>ws.addRow(line(r,i).map(v=>typeof v==='string'?safe(v):v)));
  res.set({'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="registrations.xlsx"'});await wb.xlsx.write(res);res.end()});
R('post','/api/admin/settings',aauth,async(req,res)=>{const a=Number((req.body||{}).seniorAge);if(!Number.isInteger(a)||a<40||a>100)return bad(res,'Enter an age between 40 and 100.');
  await q("update settings set value=$1 where key='senior_age'",[String(a)]);res.json({ok:true})});
// ---- admin: volunteer accounts (name + mobile number login; no PIN)
R('get','/api/admin/volunteers',aauth,async(_,res)=>res.json({volunteers:(await q('select v.id,v.name,v.phone,v.active,count(r.id)::int n from volunteers v left join registrations r on r.volunteer_id=v.id group by v.id order by v.id')).rows}));
R('post','/api/admin/volunteers',aauth,async(req,res)=>{const b=req.body||{},name=String(b.name||'').trim().replace(/\s+/g,' '),phone=phoneOf(b.phone);
  if(name.length<2||name.length>60)return bad(res,'Enter the volunteer name.');if(!okPhone(phone))return bad(res,'Enter a valid 10-digit mobile number.');
  try{await q('insert into volunteers(name,phone) values($1,$2)',[name,phone])}catch(e){if(e.code==='23505')return bad(res,'A volunteer with this mobile number already exists.',409);throw e}
  res.json({ok:true})});
R('post','/api/admin/volunteers/:id/active',aauth,async(req,res)=>{const r=await q('update volunteers set active=$1 where id=$2',[!!(req.body||{}).active,+req.params.id]);r.rowCount?res.json({ok:true}):bad(res,'Not found.',404)});
app.use(express.static('public'));
q(`create table if not exists volunteers(id serial primary key,name text not null,phone char(10) not null unique,active boolean not null default true,created_at timestamptz not null default now());
alter table volunteers drop column if exists pin_hash;
create table if not exists registrations(id serial primary key,name text not null,age int not null,phone char(10) not null,place text not null,colour text not null check(colour in('RED','GREEN','YELLOW','BLUE','WHITE')),created_at timestamptz not null default now());
alter table registrations drop constraint if exists registrations_phone_key;
alter table registrations add column if not exists volunteer_id int references volunteers(id);
alter table registrations add column if not exists volunteer_name text;
create index if not exists reg_vol on registrations(volunteer_id);
create table if not exists settings(key text primary key,value text not null);
insert into settings values('senior_age','60') on conflict do nothing;`).then(()=>app.listen(PORT,()=>console.log('Running on',PORT))).catch(e=>{console.error(e);process.exit(1)});
