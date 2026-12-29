import {config} from './config.js';
export const configured=Boolean(config.url&&config.key);
const slot='bozorcha.session.'+config.url;
let session=null;try{session=JSON.parse(sessionStorage.getItem(slot)||'null')}catch{}
export const current=()=>session;
function save(s){session=s;try{if(s)sessionStorage.setItem(slot,JSON.stringify(s));else sessionStorage.removeItem(slot)}catch{}}
function base(){if(!configured)throw Error('Configure web/config.js first.');const u=new URL(config.url);if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))throw Error('HTTPS required');if(u.pathname!=='/'||u.search||u.hash||u.username||u.password)throw Error('Invalid project URL');if(!config.key.startsWith('sb_publishable_')){let role;try{role=JSON.parse(atob(config.key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role}catch{}if(role!=='anon')throw Error('Use only a publishable or legacy anon key.')}return u.origin;}
async function req(path,{method='GET',body,token,prefer}={}){const auth=token||(!config.key.startsWith('sb_publishable_')?config.key:null);const r=await fetch(base()+path,{method,headers:{apikey:config.key,...(auth?{Authorization:'Bearer '+auth}:{}),'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});const raw=await r.text();let data;try{data=JSON.parse(raw)}catch{data=raw}if(!r.ok)throw Error(data?.message||data?.msg||data?.error_description||data?.error||'HTTP '+r.status);return data;}
let epoch=0,changing=false,refreshing=null;
export const authGeneration=()=>epoch;
function staleSession(){const e=Error('Session changed. Review the current account before retrying.');e.code='STALE_SESSION';return e;}
function sameEpoch(ticket){if(ticket!==epoch)throw staleSession();}
function stable(ticket){sameEpoch(ticket);if(changing)throw staleSession();}
function beginAuth(){const ticket=++epoch;changing=true;refreshing=null;save(null);return ticket;}
function finishAuth(ticket){if(ticket===epoch)changing=false;}
function validSession(s){return !!s&&typeof s.access_token==='string'&&s.access_token.length>0&&typeof s.user?.id==='string'&&s.user.id.length>0;}
async function access(ticket){
 stable(ticket);
 if(!session)return undefined;
 if(!validSession(session))throw Error('Invalid session; sign in again.');
 if(session.expires_at>Date.now()/1000+60)return session.access_token;
 if(!refreshing||refreshing.ticket!==ticket){
  const original=session,flight={ticket,promise:null};refreshing=flight;
  flight.promise=(async()=>{
   try{
    const next=await req('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:original.refresh_token}});
    stable(ticket);
    if(session!==original||!validSession(next)||next.user.id!==original.user.id)throw Error('Invalid refreshed session; sign in again.');
    save(next);return next.access_token;
   }catch(e){
    if(ticket!==epoch||changing||session!==original)throw staleSession();
    save(null);epoch++;throw e;
   }finally{if(refreshing===flight)refreshing=null;}
  })();
 }
 return refreshing.promise;
}
export async function login(email,password){
 const ticket=beginAuth();
 try{const s=await req('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});sameEpoch(ticket);if(!validSession(s))throw Error('Invalid session.');save(s);}
 catch(e){sameEpoch(ticket);throw e;}finally{finishAuth(ticket);}
}
export async function signup(email,password){
 const ticket=beginAuth();
 try{const s=await req('/auth/v1/signup',{method:'POST',body:{email,password}});sameEpoch(ticket);if(s?.access_token){if(!validSession(s))throw Error('Invalid session.');save(s);return true;}return false;}
 catch(e){sameEpoch(ticket);throw e;}finally{finishAuth(ticket);}
}
export async function logout(){
 const old=session,ticket=beginAuth();
 try{if(old?.access_token)await req('/auth/v1/logout',{method:'POST',token:old.access_token});sameEpoch(ticket);}
 catch(e){sameEpoch(ticket);throw e;}finally{finishAuth(ticket);}
}
export async function db(path,opts={}){
 const ticket=epoch;stable(ticket);
 const token=await access(ticket);stable(ticket);
 try{const result=await req('/rest/v1/'+path,{...opts,token});stable(ticket);return result;}
 catch(e){stable(ticket);throw e;}
}
export const rpc=(name,body={})=>db('rpc/'+name,{method:'POST',body});
