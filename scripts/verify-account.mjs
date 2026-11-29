// Uses an existing account. Never logs or persists credentials or session tokens.
// Imports the requested presentation sources without removing existing data.
import fs from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {createClient} from '@supabase/supabase-js';
import {pipeline,env} from '@huggingface/transformers';
import {demoState} from '../lib/demo.ts';
import {splitPassages} from '../lib/materials.ts';
function readEnv(path){return Object.fromEntries(fs.readFileSync(path,'utf8').replace(/^\uFEFF/,'').split(/\r?\n/).filter(l=>l.trim()&&!l.trim().startsWith('#')).map(line=>{const i=line.indexOf('=');let value=line.slice(i+1).trim();if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'")))value=value.slice(1,-1);return [line.slice(0,i).trim(),value];}));}
const config=readEnv('.env.local'),credentials=readEnv('.env.live-test.local');
const client=createClient(config.NEXT_PUBLIC_SUPABASE_URL,config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
function check(error){if(error)throw new Error(error.message);}
function expect(value,message){if(!value)throw new Error(message);}
const pass=(stage,detail={})=>console.log(JSON.stringify({stage,status:'PASS',...detail}));let stage='existing account login';
try{
 const email=credentials.LIVE_TEST_EMAIL,password=credentials.LIVE_TEST_PASSWORD;
 expect(email&&password,'Fill LIVE_TEST_EMAIL and LIVE_TEST_PASSWORD in .env.live-test.local.');
 const login=await client.auth.signInWithPassword({email,password});check(login.error);expect(login.data.session,'No session after login.');const user=login.data.user;pass(stage);
 stage='Next.js session and redirect';
 const require=createRequire(import.meta.url),{encodeReply}=require('next/dist/compiled/react-server-dom-webpack/client.node');
 const manifest=JSON.parse(fs.readFileSync('.next/server/server-reference-manifest.json','utf8'));
 const action=Object.keys(manifest.node).find(id=>manifest.node[id].exportedName==='authenticate');
 const form=new FormData();form.set('email',email);form.set('password',password);form.set('mode','login');
 const response=await fetch('http://127.0.0.1:5173/login',{method:'POST',headers:{'Next-Action':action,Origin:'http://127.0.0.1:5173'},body:await encodeReply([form]),redirect:'manual'});
 expect(response.headers.get('x-action-redirect')?.startsWith('/;'),'Server login did not redirect to workspace.');
 const cookies=response.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
 const workspace=await fetch('http://127.0.0.1:5173/',{headers:{Cookie:cookies},redirect:'manual'});
 expect(workspace.status===200&&(await workspace.text()).includes('My materials'),'Workspace failed to render with authenticated cookies.');pass(stage);
 stage='Storage and MiniLM indexing';
 env.cacheDir='./.model-cache';const model=await pipeline('feature-extraction','Xenova/all-MiniLM-L6-v2',{dtype:'q8'});
 const embed=async text=>Array.from((await model(text,{pooling:'mean',normalize:true})).data);
 const existing=await client.from('gapfinder_documents').select('id,name,indexing_status');check(existing.error);
 for(const source of demoState().materials){
  const found=existing.data.find(d=>d.name===source.name);if(found?.indexing_status==='ready')continue;
  const id=found?.id||randomUUID(),path=`${user.id}/${id}/source.txt`;
  if(!found){
   check((await client.storage.from('gapfinder-materials').upload(path,new Blob([source.text],{type:'text/plain'}))).error);
   const download=await client.storage.from('gapfinder-materials').download(path);check(download.error);expect(await download.data.text()===source.text,'Storage round trip mismatch.');
   check((await client.from('gapfinder_documents').insert({id,user_id:user.id,name:source.name,kind:source.kind,content:source.text,content_hash:createHash('sha256').update(source.text).digest('hex'),storage_path:path,indexing_status:'indexing'})).error);
  }
  const rows=[];for(const passage of splitPassages(source.text))rows.push({...passage,document_id:id,user_id:user.id,embedding:await embed(passage.content)});
  check((await client.from('gapfinder_chunks').delete().eq('document_id',id)).error);
  check((await client.from('gapfinder_chunks').insert(rows)).error);
  check((await client.from('gapfinder_documents').update({indexing_status:'ready'}).eq('id',id)).error);
  console.log(JSON.stringify({indexedSample:source.name,passages:rows.length}));
 }pass(stage);
 stage='pgvector retrieval';const embedding=await embed('Cell structure');
 const matches=await client.rpc('gapfinder_match_chunks',{query_embedding:embedding,filter_kind:'Notes'});check(matches.error);expect(matches.data.length>0,'Vector search returned no source passages.');pass(stage,{passages:matches.data.length});
 async function ai(body){const result=await client.functions.invoke('gapfinder-ai',{body});if(result.error){let message=result.error.message;try{message=(await result.error.context.json()).error||message;}catch{}throw new Error(message);}return result.data;}
 stage='Live Groq question';const quiz=await ai({mode:'quiz',question:'Cell structure',embedding});expect(quiz.quizId&&quiz.questions?.[0]?.prompt,'Missing generated question.');expect(!('answer' in quiz.questions[0]),'Answer key exposed.');pass(stage);
 stage='Live Groq cited explanation';const explanation=await ai({mode:'explain',question:'Cell structure',embedding});expect(explanation.answer&&explanation.chunks?.length>0,'Missing explanation or citations.');pass(stage,{citations:explanation.chunks.length});
 stage='Live Groq answer evaluation';const answer=demoState().materials.find(m=>m.kind==='Notes'&&m.text.startsWith('Cell structure')).text;
 const evaluation=await ai({mode:'evaluate',quizId:quiz.quizId,answers:{0:answer}});expect(typeof evaluation.scores?.['Cell structure']==='number'&&evaluation.feedback?.length===1,'Missing scores or feedback.');pass(stage,{score:evaluation.scores['Cell structure']});
 stage='Saved progress and revision settings';const attempts=await client.from('gapfinder_attempts').select('scores').eq('quiz_id',quiz.quizId);check(attempts.error);expect(attempts.data.length===1,'Evaluated attempt was not persisted.');
 const prefs=await client.from('gapfinder_workspaces').select('*').eq('user_id',user.id).maybeSingle();check(prefs.error);
 const settings={user_id:user.id,days:prefs.data?.days??5,minutes:prefs.data?.minutes??120,done:prefs.data?.done??[]};
 check((await client.from('gapfinder_workspaces').upsert(settings)).error);const saved=await client.from('gapfinder_workspaces').select('days,minutes,done').single();check(saved.error);expect(saved.data.days===settings.days,'Settings were not persisted.');pass(stage);
 console.log(JSON.stringify({result:'ALL LIVE CHECKS PASSED'}));
}catch(error){console.log(JSON.stringify({stage,status:'FAIL',error:error.message}));process.exitCode=1;}
finally{await client.auth.signOut({scope:'local'});}
