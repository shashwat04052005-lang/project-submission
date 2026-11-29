import {initial,retrieve,type State} from './engine.ts';

export function demoState():State{
 const state=structuredClone(initial);
 state.materials=state.materials.map(m=>({...m,name:m.name.replaceAll('\u00c2',''),indexingStatus:'ready'}));
 state.done=['0-0-Photosynthesis'];
 return state;
}

const examples=[
 {topic:'Cell structure',prompt:'Which organelles produce ATP through cellular respiration?',answer:'Mitochondria',accepted:['mitochondria','mitochondrion'],evidence:'Mitochondria produce ATP'},
 {topic:'Biomolecules',prompt:'What are proteins made of?',answer:'Amino acids',accepted:['amino acids','amino acid'],evidence:'Proteins are polymers of amino acids'},
 {topic:'Cell division',prompt:'How many haploid daughter cells does meiosis produce?',answer:'Four',accepted:['four','4','four haploid cells','4 haploid cells'],evidence:'Meiosis produces four haploid cells'},
 {topic:'Photosynthesis',prompt:'Where in the chloroplast does the Calvin cycle occur?',answer:'Stroma',accepted:['stroma','the stroma','in the stroma'],evidence:'The Calvin cycle occurs in the stroma'},
 {topic:'Respiration',prompt:'What is the final electron acceptor in aerobic respiration?',answer:'Oxygen',accepted:['oxygen','o2'],evidence:'Oxygen is the final electron acceptor'},
 {topic:'Plant transport',prompt:'Which tissue transports sugars from sources to sinks?',answer:'Phloem',accepted:['phloem','the phloem'],evidence:'Phloem transports sugars'},
];

export function demoQuestions(state:State){return examples.flatMap(q=>{
 const citation=retrieve(state,q.topic).find(c=>c.text.includes(q.evidence));
 return citation?[{...q,citation,explanation:citation.text}]:[];
});}

export function evaluateDemo(questions:ReturnType<typeof demoQuestions>,answers:Record<number,string>){
 return questions.map((q,index)=>{
  const normalized=(answers[index]||'').toLowerCase().replace(/[.!?]+$/,'').trim();
  const score=q.accepted.includes(normalized)?100:0;
  return {score,answer:q.answer,citation:q.citation,explanation:`${score?'Correct.':'Review this passage.'} ${q.citation.text} (Demo scoring uses accepted sample answers; live accounts use Groq evaluation.)`};
 });
}
