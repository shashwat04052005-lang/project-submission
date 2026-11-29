import test from 'node:test';
import assert from 'node:assert/strict';
import {generateJSON,DEFAULT_GROQ_MODEL} from '../supabase/functions/gapfinder-ai/groq.ts';
const ok=()=>Response.json({choices:[{message:{content:'{"answer":"supported"}'}}]});
test('retired model overrides are upgraded to the current default',async()=>{
 let used;const result=await generateJSON('test-key','Explain',{},'llama-3.3-70b-versatile',async(url,options)=>{assert.equal(url,'https://api.groq.com/openai/v1/chat/completions');used=JSON.parse(options.body).model;return ok();});
 assert.equal(used,DEFAULT_GROQ_MODEL);assert.equal(result.answer,'supported');
});
test('model 404 retries an available Groq model once',async()=>{
 const models=[];await generateJSON('test-key','Explain',{},undefined,async(_,options)=>{models.push(JSON.parse(options.body).model);return models.length===1?Response.json({error:{code:'model_not_found'}},{status:404}):ok();});
 assert.deepEqual(models,['openai/gpt-oss-120b','openai/gpt-oss-20b']);
});
test('authentication and quota errors are explicit and never retried',async()=>{
 for(const [status,message] of [[401,/rejected GROQ_API_KEY/],[429,/rate limit or quota/]]){let calls=0;await assert.rejects(()=>generateJSON('test-key','Explain',{},undefined,async()=>{calls++;return Response.json({error:{}},{status});}),message);assert.equal(calls,1);}
});
test('non-JSON model answers fail clearly',async()=>{
 await assert.rejects(()=>generateJSON('test-key','Explain',{},undefined,async()=>Response.json({choices:[{message:{content:'not JSON'}}]})),/invalid JSON/);
});
