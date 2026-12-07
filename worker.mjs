const encoder = new TextEncoder();
const COOKIE = '__Host-midnight';
const TTL = 8 * 60 * 60;
const headers = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'};
const json = (body,status=200,extra={}) => new Response(JSON.stringify(body),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8',...extra}});
const digest = async value => new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value)));
function same(a,b){if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a[i]^b[i];return d===0;}
const hex = bytes => Array.from(new Uint8Array(bytes), x=>x.toString(16).padStart(2,'0')).join('');
async function sign(value,env){const k=await crypto.subtle.importKey('raw',encoder.encode(env.SESSION_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',k,encoder.encode(value)));}
async function authorized(request,env){const token=(request.headers.get('Cookie')||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);if(!token)return false;const parts=token.split('.');if(parts.length!==3)return false;const [exp,nonce,sig]=parts;if(!/^\d{10}$/.test(exp)||!/^[a-f0-9]{32}$/.test(nonce)||!/^[a-f0-9]{64}$/.test(sig))return false;if(Number(exp)<=Math.floor(Date.now()/1000))return false;return same(encoder.encode(sig),encoder.encode(await sign(exp+'.'+nonce,env)));}
function cookie(value,age){return `${COOKIE}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Strict`;}
async function page(request,env,path){const u=new URL(request.url);u.pathname=path;u.search='';const a=await env.ASSETS.fetch(new Request(u,{method:request.method}));const h=new Headers(a.headers);for(const [k,v] of Object.entries(headers))h.set(k,v);return new Response(a.body,{status:a.status,headers:h});}
export default {async fetch(request,env){try{
 const url=new URL(request.url),path=url.pathname,method=request.method;
 if((method==='GET'||method==='HEAD')&&['/','/index.html'].includes(path))return page(request,env,'/index.html');
 if((method==='GET'||method==='HEAD')&&(['/mandarin-a.webp','/mandarin-b.webp'].includes(path)||/^\/mandarin-v54-[1-7]\.webp$/.test(path))){
  const asset=await env.ASSETS.fetch(request);const h=new Headers(asset.headers);h.set('Cache-Control','public, max-age=86400');h.set('X-Content-Type-Options','nosniff');return new Response(asset.body,{status:asset.status,headers:h});
 }
 if(!env.ENTRY_PHRASE||!env.SESSION_SECRET||env.SESSION_SECRET.length<32)return json({error:'Not configured'},503);
 if(method==='POST'&&request.headers.get('Origin')!==url.origin)return json({error:'Origin rejected'},403);
 if(path==='/api/login'&&method==='POST'){
  const key=request.headers.get('CF-Connecting-IP')||'unknown';if(!env.LOGIN_LIMIT)return json({error:'Rate limit not configured'},503);
  if(!(await env.LOGIN_LIMIT.limit({key})).success)return json({error:'Too many attempts'},429,{'Retry-After':'60'});
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Invalid request'},415);
  const raw=await request.text();if(raw.length>1024)return json({error:'Invalid request'},400);let phrase;try{phrase=JSON.parse(raw).phrase;}catch{return json({error:'Invalid request'},400);}
  if(typeof phrase!=='string'||phrase.length>128||!same(await digest(phrase.trim()),await digest(env.ENTRY_PHRASE)))return json({error:'Invalid phrase'},401);
  const payload=Math.floor(Date.now()/1000+TTL)+'.'+hex(crypto.getRandomValues(new Uint8Array(16)));return json({ok:true},200,{'Set-Cookie':cookie(payload+'.'+await sign(payload,env),TTL)});
 }
 if(path==='/api/logout'&&method==='POST')return json({ok:true},200,{'Set-Cookie':cookie('',0)});
 const auth=await authorized(request,env);
 if((path==='/api/guests'&&method==='GET')||(path==='/api/table'&&method==='POST')){
  if(!auth)return json({error:'Unauthorized'},401);
  let guests;try{guests=JSON.parse(env.GUESTS_JSON||'[]');}catch{return json({error:'Invalid guest configuration'},503);}
  if(!Array.isArray(guests)||guests.length>70||!guests.every(g=>g&&typeof g.name==='string'&&g.name.trim()&&g.name.length<=180&&Number.isInteger(g.table)&&g.table>=1&&g.table<=8))return json({error:'Invalid guest configuration'},503);
  for(let n=1;n<=8;n++)if(guests.filter(g=>g.table===n).length>([3,6].includes(n)?5:10))return json({error:'Table capacity exceeded'},503);
  if(path==='/api/guests')return json(guests.map(({name})=>({name})));
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Invalid request'},415);
  const raw=await request.text();if(raw.length>1024)return json({error:'Invalid request'},400);
  let name;try{name=JSON.parse(raw).name;}catch{return json({error:'Invalid request'},400);}
  if(typeof name!=='string'||name.length>180)return json({error:'Invalid request'},400);
  const matches=guests.filter(g=>g.name===name);
  if(matches.length!==1)return json({error:'Guest not found or ambiguous'},404);
  return json({table:matches[0].table});
 }
 if((method==='GET'||method==='HEAD')&&['/','/index.html','/login.html'].includes(path))return page(request,env,auth?'/index.html':'/login.html');
 return json({error:'Not found'},404);
 }catch{return json({error:'Service unavailable'},503);}}};
