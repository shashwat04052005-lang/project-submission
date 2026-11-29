import {browserSupabase} from './supabase/client';
import type {Material,State} from './engine';
import {splitPassages} from './materials';
export const emptyState:State={materials:[],attempts:[],days:5,minutes:120,done:[]};
function check(error:{message:string}|null){if(error)throw new Error(error.message);}
async function owner(){const client=browserSupabase();const {data:{user},error}=await client.auth.getUser();check(error);if(!user)throw new Error('Please sign in again.');return {client,user};}
export async function loadState():Promise<State>{
 const {client,user}=await owner();const [docs,attempts,workspace]=await Promise.all([client.from('gapfinder_documents').select('id,name,kind,content,indexing_status').order('created_at'),client.from('gapfinder_attempts').select('created_at,scores,feedback').order('created_at'),client.from('gapfinder_workspaces').select('*').eq('user_id',user.id).maybeSingle()]);
 check(docs.error);check(attempts.error);check(workspace.error);
 return {materials:(docs.data||[]).map(d=>({id:d.id,name:d.name,kind:d.kind,text:d.content,indexingStatus:d.indexing_status})),attempts:(attempts.data||[]).map(a=>({date:a.created_at,scores:a.scores})),days:workspace.data?.days??5,minutes:workspace.data?.minutes??120,done:workspace.data?.done??[]};
}
export async function savePreferences(state:State){const {client,user}=await owner();check((await client.from('gapfinder_workspaces').upsert({user_id:user.id,days:state.days,minutes:state.minutes,done:state.done,updated_at:new Date().toISOString()})).error);}
export async function saveMaterial(material:Material,file?:File){
 if(material.text.length>80000)throw new Error('Text exceeds 80,000 characters. Split this document into smaller files.');
 const {client,user}=await owner();const path=`${user.id}/${material.id}/${file?'original':'source.txt'}`;
 check((await client.storage.from('gapfinder-materials').upload(path,file||new Blob([material.text],{type:'text/plain'}),{contentType:file?.type||'text/plain',upsert:false})).error);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(material.text)))).map(x=>x.toString(16).padStart(2,'0')).join('');
 const insert=await client.from('gapfinder_documents').insert({id:material.id,user_id:user.id,name:material.name,kind:material.kind,content:material.text,content_hash:hash,storage_path:path});
 if(insert.error){await client.storage.from('gapfinder-materials').remove([path]);check(insert.error);}await indexMaterial(material);
}
export async function indexMaterial(material:Material){
 const {client,user}=await owner();try{
  check((await client.from('gapfinder_documents').update({indexing_status:'indexing'}).eq('id',material.id)).error);
  const passages=splitPassages(material.text);if(passages.length>120)throw new Error('Document exceeds 120 passages. Split it into smaller documents.');
  const {embed}=await import('./embeddings');const rows=[];
  for(const passage of passages)rows.push({...passage,id:crypto.randomUUID(),document_id:material.id,user_id:user.id,embedding:await embed(passage.content)});
  check((await client.from('gapfinder_chunks').delete().eq('document_id',material.id)).error);
  if(rows.length)check((await client.from('gapfinder_chunks').insert(rows)).error);
  check((await client.from('gapfinder_documents').update({indexing_status:'ready'}).eq('id',material.id)).error);
 }catch(error){await client.from('gapfinder_documents').update({indexing_status:'failed'}).eq('id',material.id);throw error;}
}
export async function removeMaterial(id:string){const {client}=await owner();const row=await client.from('gapfinder_documents').select('storage_path').eq('id',id).single();check(row.error);check((await client.storage.from('gapfinder-materials').remove([row.data!.storage_path])).error);check((await client.from('gapfinder_documents').delete().eq('id',id)).error);}
export async function callAI(body:Record<string,unknown>){const client=browserSupabase();const {data,error}=await client.functions.invoke('gapfinder-ai',{body});if(error){let message=error.message;try{message=(await error.context.json()).error||message;}catch{}throw new Error(message);}return data;}
export async function queryAI(question:string,mode:'quiz'|'explain'){const {embed}=await import('./embeddings');return callAI({mode,question,embedding:await embed(question)});}
