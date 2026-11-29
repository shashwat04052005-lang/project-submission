export function splitPassages(text:string){
 const passages:{content:string;section:number;page:number|null}[]=[];let page:number|null=null;
 for(const part of text.split(/(\n\nPage \d+\n)/)){
  const marker=part.match(/^\n\nPage (\d+)\n$/);if(marker){page=Number(marker[1]);continue;}
  const normalized=part.trim();if(!normalized)continue;
  for(let offset=0;offset<normalized.length;offset+=700){const content=normalized.slice(offset,offset+900).trim();if(content)passages.push({content,section:passages.length+1,page});if(offset+900>=normalized.length)break;}
 }return passages;
}
