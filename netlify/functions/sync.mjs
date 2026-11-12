// Same-origin bridge: Netlify -> Google Apps Script. Keeps the Apps Script URL and shared secret off the public website.
import { timingSafeEqual } from 'node:crypto';
function reply(obj,status=200){return Response.json(obj,{status,headers:{'Cache-Control':'no-store'}})}
function equal(a,b){const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&timingSafeEqual(x,y)}
export default async (request) => {
 if(request.method!=='POST')return reply({ok:false,error:'Usa POST'},405);
 const expected=process.env.SYNC_TOKEN;
 const url=process.env.APPS_SCRIPT_EXEC_URL;
 if(!expected||!url||!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(url))
    return reply({ok:false,error:'Configura SYNC_TOKEN y APPS_SCRIPT_EXEC_URL en Netlify'},503);
 const supplied=request.headers.get('X-Sync-Key')||'';
 if(!equal(supplied,expected))return reply({ok:false,error:'Clave de sincronización incorrecta'},401);
 const body=await request.text();
 if(body.length>30000)return reply({ok:false,error:'Registro demasiado grande'},413);
 let item;
 try{item=JSON.parse(body)}catch{return reply({ok:false,error:'Datos JSON no válidos'},400)}
 if(!item||typeof item.registroId!=='string'||item.registroId.length>128||!/^[a-zA-Z0-9_-]+$/.test(item.registroId))
   return reply({ok:false,error:'Identificador de registro no válido'},400);
 try{
  const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),22000);
  let response;
  try{response=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({token:expected,datos:item}),redirect:'follow',signal:ctrl.signal});}
  finally{clearTimeout(timer)}
  const raw=await response.text();
  if(!response.ok)throw new Error('Google Apps Script respondió HTTP '+response.status);
  let data;try{data=JSON.parse(raw)}catch{throw new Error('Google Apps Script no devolvió JSON; revisa el despliegue y los permisos')}
  if(!data.ok||data.registroId!==item.registroId)throw new Error(data.error||'Google Apps Script no confirmó el registro');
  return reply({ok:true,registroId:data.registroId,fila:data.fila,duplicate:Boolean(data.duplicate)});
 }catch(e){return reply({ok:false,error:String(e.message||e).slice(0,240)},502)}
};
