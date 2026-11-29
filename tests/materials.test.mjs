import test from 'node:test';
import assert from 'node:assert/strict';
import {splitPassages} from '../lib/materials.ts';
test('PDF page markers survive chunking for citations',()=>{
 const chunks=splitPassages('\n\nPage 1\n'+('First page evidence. '.repeat(80))+'\n\nPage 2\nSecond page evidence.');
 assert.ok(chunks.length>2);assert.equal(chunks.at(-1).page,2);assert.equal(chunks[0].page,1);
 assert.deepEqual(chunks.map(c=>c.section),chunks.map((_,i)=>i+1));assert.ok(chunks.every(c=>c.content.length<=900));
});
test('overlap preserves evidence across chunk boundaries',()=>{
 const text='a'.repeat(1800);const chunks=splitPassages(text);
 assert.equal(chunks[0].content.slice(-200),chunks[1].content.slice(0,200));assert.equal(chunks.at(-1).content.length,400);
});
test('empty source does not create an empty indexed passage',()=>assert.deepEqual(splitPassages('  \n\n '),[]));
