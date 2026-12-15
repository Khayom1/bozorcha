import {config} from './config.js';
export const configured=Boolean(config.url&&config.key);
const slot='bozorcha.session.'+config.url;
let session=null;try{session=JSON.parse(sessionStorage.getItem(slot)||'null')}catch{}
export const current=()=>session;
function save(s){session=s;try{if(s)sessionStorage.setItem(slot,JSON.stringify(s));else sessionStorage.removeItem(slot)}catch{}}
function base(){if(!configured)throw Error('Configure web/config.js first.');const u=new URL(config.url);if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))throw Error('HTTPS required');if(u.pathname!=='/'||u.search||u.hash||u.username||u.password)throw Error('Invalid project URL');if(!config.key.startsWith('sb_publishable_')){let role;try{role=JSON.parse(atob(config.key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role}catch{}if(role!=='anon')throw Error('Use only a publishable or legacy anon key.')}return u.origin;}
async function req(path,{method='GET',body,token,prefer}={}){const auth=token||(!config.key.startsWith('sb_publishable_')?config.key:null);const r=await fetch(base()+path,{method,redirect:'error',cache:'no-store',credentials:'omit',headers:{apikey:config.key,...(auth?{Authorization:'Bearer '+auth}:{}),'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});const raw=await r.text();let data;try{data=JSON.parse(raw)}catch{data=raw}if(!r.ok)throw Error(data?.message||data?.msg||data?.error_description||data?.error||'HTTP '+r.status);return data;}
let refreshing;
async function access(){if(!session)return undefined;if(session.expires_at>Date.now()/1000+60)return session.access_token;if(!refreshing)refreshing=(async()=>{try{const s=await req('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:session.refresh_token}});save(s);return s.access_token}catch(e){save(null);throw e}finally{refreshing=null}})();return refreshing;}
export async function login(email,password){const s=await req('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});save(s);}
export async function signup(email,password){const s=await req('/auth/v1/signup',{method:'POST',body:{email,password}});if(s.access_token)save(s);return Boolean(s.access_token);}
export async function logout(){try{if(session)await req('/auth/v1/logout',{method:'POST',token:await access()})}finally{save(null)}}
export async function db(path,opts={}){return req('/rest/v1/'+path,{...opts,token:await access()});}
export const rpc=(name,body={})=>db('rpc/'+name,{method:'POST',body});
