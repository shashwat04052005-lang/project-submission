import test from 'node:test';
import assert from 'node:assert/strict';
import {demoState,demoQuestions,evaluateDemo} from '../lib/demo.ts';
import {topics,mastery,priority} from '../lib/engine.ts';

test('presentation starts with sources, six topics, history and visible learning gaps',()=>{
 const state=demoState();
 assert.equal(state.materials.length,8);assert.equal(topics(state).length,6);assert.equal(state.attempts.length,3);
 const ranked=topics(state).sort((a,b)=>priority(state,b)-priority(state,a));
 assert.equal(ranked[0],'Photosynthesis');assert.equal(mastery(state,'Photosynthesis'),35);
 assert.equal(state.days,5);assert.ok(state.done.length>0);
});
test('every sample question cites a saved document passage that supports its answer',()=>{
 const state=demoState(),questions=demoQuestions(state);assert.equal(questions.length,6);
 for(const q of questions){assert.ok(q.citation.text.includes(q.evidence));assert.ok(state.materials.some(m=>m.text.includes(q.citation.text)));}
});
test('sample quiz accepts supported equivalents and updates topic mastery',()=>{
 const state=demoState(),questions=demoQuestions(state);
 const answers={0:'mitochondrion',1:'amino acids',2:'4',3:'in the stroma',4:'O2',5:'phloem'};
 const feedback=evaluateDemo(questions,answers);assert.ok(feedback.every(f=>f.score===100));
 const scores=Object.fromEntries(questions.map((q,i)=>[q.topic,feedback[i].score]));
 state.attempts.push({date:'2026-11-29',scores});assert.equal(mastery(state,'Photosynthesis'),100);
 assert.ok(evaluateDemo(questions,{}) .every(f=>f.score===0));
});
test('reset creates fresh data without retaining modifications',()=>{
 const edited=demoState();edited.materials=[];edited.attempts=[];edited.done=[];
 assert.equal(demoState().materials.length,8);assert.equal(demoState().attempts.length,3);assert.equal(demoState().done.length,1);
});
