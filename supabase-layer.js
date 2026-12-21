// Lapisan data Supabase: menggantikan localStorage/IndexedDB tanpa mengubah tampilan & fitur.
// Dimuat sebelum app.js; memakai variabel global D, uid, toast milik app.js saat dijalankan.
const CFG=window.JQHNU_CONFIG||{};
const SB=window.supabase&&CFG.SUPABASE_URL?window.supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_ANON_KEY):null;
let CACHE=null,SBU=null,SNAP={};
const COLL=['users','posts','events','articles','media','reports','org'];
const EMPTY=()=>({users:[],posts:[],events:[],articles:[],media:[],reports:[],org:[],set:{name:'JQHNU',open:true,appr:true},sv:0});
const clone=o=>JSON.parse(JSON.stringify(o));
const strip=(k,x)=>{if(k!=='users')return x;const{role,ok,...r}=x;return r};
const snapOf=C=>{const m={};for(const k of COLL)for(const x of C[k])m[k+'/'+x.id]=JSON.stringify(strip(k,x));m['set/main']=JSON.stringify(C.set);return m};
function load(){D=clone(CACHE||EMPTY());D.org=D.org||[]}
async function allDocs(){let o=[],i=0;for(;;){const{data,error}=await SB.from('docs').select('coll,id,data').range(i,i+999);if(error)throw error;o=o.concat(data);if(data.length<1000)return o;i+=1000}}
async function pull(){
  const[docs,r]=await Promise.all([allDocs(),SB.from('roles').select('user_id,role,active')]),C=EMPTY();
  for(const x of docs){if(x.coll==='set')Object.assign(C.set,x.data);else if(C[x.coll])C[x.coll].push(x.data)}
  const R=Object.fromEntries((r.data||[]).map(z=>[z.user_id,z]));
  C.users.forEach(u=>{const z=R[u.id]||{};u.role=z.role||'member';u.ok=z.active!==false});
  C.set.open=C.set.open!==false;C.set.appr=C.set.appr!==false;C.org=C.org||[];
  CACHE=C;SNAP=snapOf(C);load();
}
function save(){
  if(!SB||!SBU)return;
  const now=snapOf(D),ups=[],dels=[],roles=[];
  const owner=(c,d)=>(c==='posts'||c==='media'||c==='reports')?(d.by||SBU.id):c==='users'?d.id:SBU.id;
  for(const k in now)if(now[k]!==SNAP[k]){const i=k.indexOf('/'),c=k.slice(0,i),d=JSON.parse(now[k]);ups.push({coll:c,id:k.slice(i+1),data:d,owner:owner(c,d)})}
  for(const k in SNAP)if(!(k in now)){const i=k.indexOf('/');dels.push([k.slice(0,i),k.slice(i+1)])}
  const old=Object.fromEntries((CACHE?CACHE.users:[]).map(u=>[u.id,u]));
  D.users.forEach(u=>{const o=old[u.id];if(o&&(o.role!==u.role||o.ok!==u.ok))roles.push(u)});
  CACHE=clone(D);SNAP=now;
  (async()=>{try{
    for(let i=0;i<ups.length;i+=50){const r=await SB.from('docs').upsert(ups.slice(i,i+50));if(r.error)throw r.error}
    for(const[c,id]of dels){const r=await SB.from('docs').delete().eq('coll',c).eq('id',id);if(r.error)throw r.error}
    for(const u of roles){const r=await SB.from('roles').update({role:u.role,active:u.ok}).eq('user_id',u.id);if(r.error)throw r.error}
  }catch(e){toast('Gagal menyimpan ke server: '+(e.message||'izin ditolak'));pull().then(render).catch(()=>{})}})();
}
async function putFile(f){
  if(!SBU){toast('Masuk untuk mengunggah file');return null}
  try{const ext=((f.name.split('.').pop()||'bin').replace(/[^a-z0-9]/gi,'')||'bin').slice(0,8).toLowerCase(),id=SBU.id+'/'+uid()+'.'+ext,t=f.type||'application/octet-stream';
    const r=await SB.storage.from('uploads').upload(id,f,{contentType:t});if(r.error)throw r.error;return{id,n:f.name,t,s:f.size}}
  catch(e){toast('Gagal mengunggah: '+(e.message||'melebihi batas paket Supabase'));return null}
}
async function furl(id){return SB.storage.from('uploads').getPublicUrl(id).data.publicUrl}
async function boot(){
  if(!SB){document.body.innerHTML='<p style="padding:24px;font-family:sans-serif">Konfigurasi Supabase belum diisi. Atur SUPABASE_URL dan SUPABASE_ANON_KEY (lihat README.md).</p>';return}
  try{const s=await SB.auth.getSession();SBU=s.data.session?s.data.session.user:null;await pull();render()}
  catch(e){document.body.insertAdjacentHTML('afterbegin','<p style="padding:12px;background:#fee;color:#900">Gagal terhubung ke server: '+esc(e.message||'')+'</p>');load();render()}
}
