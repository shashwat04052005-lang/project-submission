let extractor:Promise<import('@huggingface/transformers').FeatureExtractionPipeline>|undefined;
export const EMBEDDING_MODEL='Xenova/all-MiniLM-L6-v2';
export async function embed(text:string):Promise<number[]>{
 if(!extractor)extractor=import('@huggingface/transformers').then(async ({pipeline,env})=>{env.allowLocalModels=false;return await pipeline('feature-extraction',EMBEDDING_MODEL,{dtype:'q8',device:'wasm'});}).catch(error=>{extractor=undefined;throw error;});
 const model=await extractor;const output=await model(text,{pooling:'mean',normalize:true});const vector=Array.from(output.data,Number);
 if(vector.length!==384||vector.some(x=>!Number.isFinite(x)))throw new Error('MiniLM returned an invalid embedding.');return vector;
}
