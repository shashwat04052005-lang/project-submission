import {generateJSON} from './groq.ts';
import {createClient} from 'npm:@supabase/supabase-js@2.119.2';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
function assert(value:unknown,message:string):asserts value{if(!value)throw new Error(message);}
async function groq(instruction:string,input:unknown){
 const key=Deno.env.get('GROQ_API_KEY');if(!key)throw new Error('GROQ_API_KEY is not configured in Supabase Edge Function secrets.');
 return generateJSON(key,instruction,input,Deno.env.get('GROQ_MODEL'));
}
type Passage={id:string;content:string;source:string;section:number;page:number|null};
type Question={topic:string;prompt:string;answer:string;explanation:string;citationId:string;citation:Passage};
function checkDB(error:{message:string}|null){if(error)throw new Error(error.message);}
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});if(req.method!=='POST')return json({error:'Method not allowed'},405);
 try{
  const authorization=req.headers.get('Authorization')||'';
  const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:authorization}},auth:{persistSession:false}});
  const {data:{user},error:authError}=await client.auth.getUser();if(authError||!user)return json({error:'Sign in to continue.'},401);
  const text=await req.text();if(text.length>40000)return json({error:'Request too large'},413);const body=JSON.parse(text);
  if(body.mode==='evaluate'){
   assert(typeof body.quizId==='string'&&body.answers&&typeof body.answers==='object','Invalid submission.');
   const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
   const quiz=await admin.from('gapfinder_quizzes').select('questions').eq('id',body.quizId).eq('user_id',user.id).single();checkDB(quiz.error);
   const existing=await admin.from('gapfinder_attempts').select('scores,feedback,created_at').eq('quiz_id',body.quizId).eq('user_id',user.id).maybeSingle();checkDB(existing.error);if(existing.data)return json(existing.data);
   const questions=quiz.data!.questions as Question[];
   const answers=questions.map((_,i)=>String(body.answers[i]||'').slice(0,2000));
   const evaluation=await groq('Evaluate each student answer for conceptual correctness against its expected answer and source. Accept equivalent wording. Return {"feedback":[{"index":0,"score":0,"explanation":"..."}]}. score must be 0 to 100. One entry per question in original order.',{questions,answers});
   assert(Array.isArray(evaluation.feedback)&&evaluation.feedback.length===questions.length,'Invalid evaluation response.');
   const scores:Record<string,number>={},counts:Record<string,number>={};
   const feedback=questions.map((q,i)=>{const f=evaluation.feedback[i];assert(f.index===i&&typeof f.score==='number'&&Number.isFinite(f.score)&&f.score>=0&&f.score<=100&&typeof f.explanation==='string','Invalid evaluation response.');scores[q.topic]=(scores[q.topic]||0)+f.score;counts[q.topic]=(counts[q.topic]||0)+1;return {...f,answer:q.answer,citation:q.citation};});
   Object.keys(scores).forEach(topic=>scores[topic]=Math.round(scores[topic]/counts[topic]));
   const attempt=await admin.from('gapfinder_attempts').insert({quiz_id:body.quizId,user_id:user.id,scores,feedback}).select('scores,feedback,created_at').single();
   if(attempt.error?.code==='23505'){const winner=await admin.from('gapfinder_attempts').select('scores,feedback,created_at').eq('quiz_id',body.quizId).eq('user_id',user.id).single();checkDB(winner.error);return json(winner.data);}checkDB(attempt.error);return json(attempt.data);
  }
  assert(['quiz','explain'].includes(body.mode)&&typeof body.question==='string'&&body.question.trim().length>0&&body.question.length<=1000,'Invalid question.');
  assert(Array.isArray(body.embedding)&&body.embedding.length===384&&body.embedding.every((x:unknown)=>typeof x==='number'&&Number.isFinite(x)),'Expected a MiniLM embedding with 384 dimensions.');
  const matches=await client.rpc('gapfinder_match_chunks',{query_embedding:body.embedding,match_count:5,match_threshold:0.25,filter_kind:body.mode==='quiz'?'Notes':null,model_name:'Xenova/all-MiniLM-L6-v2'});checkDB(matches.error);
  const passages=matches.data as Passage[];if(!passages.length)return json({error:'No relevant indexed passages found. Add or re-index matching study notes first.'},422);
  if(body.mode==='explain'){
   const result=await groq('Explain using only the retrieved passages. If they do not support the question, state that clearly. Return {"answer":"...","citationIds":["source UUID"]}. Cite at least one supplied passage.',{question:body.question,passages});
   assert(typeof result.answer==='string'&&Array.isArray(result.citationIds)&&result.citationIds.length>0&&result.citationIds.every((id:string)=>passages.some(p=>p.id===id)),'Explanation failed citation validation.');
   return json({answer:result.answer,chunks:passages.filter(p=>result.citationIds.includes(p.id)).map(p=>({...p,text:p.content})),citationIds:result.citationIds});
  }
  const generated=await groq('Generate one short-answer diagnostic question about the requested topic, grounded only in retrieved passages. Return {"prompt":"...","answer":"...","explanation":"...","citationId":"source UUID"}. The cited passage must support the answer.',{topic:body.question,passages});
  assert(['prompt','answer','explanation','citationId'].every(k=>typeof generated[k]==='string'&&generated[k].length>0),'Invalid generated question.');
  const citation=passages.find(p=>p.id===generated.citationId);assert(citation,'Question failed citation validation.');
  const question:Question={...generated,topic:body.question,citation};
  const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
  const quiz=await admin.from('gapfinder_quizzes').insert({user_id:user.id,questions:[question]}).select('id').single();checkDB(quiz.error);
  return json({quizId:quiz.data!.id,questions:[{topic:question.topic,prompt:question.prompt,citation:{...citation,text:citation.content}}]});
 }catch(error){const message=error instanceof Error?error.message:'Request failed';return json({error:message},message.includes('GROQ_API_KEY')?503:400);}
});
