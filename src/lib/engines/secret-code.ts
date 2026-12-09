import {z} from "zod";
import {seeded,type Entry} from "./word-search";

export const secretCodeSettingsSchema=z.object({
 count:z.number().int().min(3).max(12),
 minLength:z.number().int().min(3).max(12),
 maxLength:z.number().int().min(3).max(15),
 revealed:z.number().int().min(1).max(8),
}).strict().refine(s=>s.minLength<=s.maxLength,"Invalid Secret Code length bounds");
export type SecretCodeSettings=z.infer<typeof secretCodeSettingsSchema>;
export type SecretCodeItem={number:number;codes:number[];checksum:string};
export type SecretCodePayload={engine:"secret-code";version:1;seed:number;settings:SecretCodeSettings;items:SecretCodeItem[];hints:{code:number;letter:string}[]};
export type SecretCodeAnswer={words:{number:number;word:string}[];alphabet:number[]};
export function secretCodePreset(level:string):SecretCodeSettings{
 return level==="Easy"?{count:4,minLength:3,maxLength:7,revealed:6}:
 level==="Hard"?{count:9,minLength:4,maxLength:12,revealed:2}:
 level==="Expert"?{count:12,minLength:5,maxLength:15,revealed:1}:
 {count:6,minLength:4,maxLength:10,revealed:4};
}
function mix<T>(array:T[],rng:()=>number){const a=[...array];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function checksum(word:string,seed:number,index:number){let h=2166136261>>>0;for(const ch of seed+":"+index+":"+word){h^=ch.charCodeAt(0);h=Math.imul(h,16777619);}return(h>>>0).toString(16).padStart(8,"0");}
export function validateSecretCode(data:SecretCodePayload,answer:SecretCodeAnswer):string[]{
 if(data?.engine!=="secret-code"||data.version!==1||(!Number.isInteger(data.seed)||data.seed< -2147483648||data.seed>2147483647)||!secretCodeSettingsSchema.safeParse(data.settings).success)return ["Invalid Secret Code contract"];
 const errors:string[]=[];const s=data.settings;
 if(!Array.isArray(data.items)||data.items.length!==s.count||!Array.isArray(data.hints)||data.hints.length!==s.revealed||
 !Array.isArray(answer?.alphabet)||answer.alphabet.length!==26||new Set(answer.alphabet).size!==26||
 answer.alphabet.some(c=>!Number.isInteger(c)||c<1||c>26)||!Array.isArray(answer?.words)||answer.words.length!==s.count)return ["Invalid Secret Code cipher or counts"];
 const usedWords=new Set<string>(),usedCodes=new Set<string>();
 for(let i=0;i<s.count;i++){
  const item=data.items[i],a=answer.words[i];
  if(!item||!a||item.number!==i+1||a.number!==i+1||typeof a.word!=="string"||!/^[A-Z]{3,15}$/.test(a.word)||a.word.length<s.minLength||a.word.length>s.maxLength||
    !Array.isArray(item.codes)||item.codes.length!==a.word.length||item.codes.some((v,j)=>v!==answer.alphabet[a.word.charCodeAt(j)-65])||item.checksum!==checksum(a.word,data.seed,i+1)){
   errors.push("Invalid encoded word or canonical solution");continue;
  }
  if(usedWords.has(a.word)||usedCodes.has(item.codes.join("-")))errors.push("Duplicate encoded word");
  usedWords.add(a.word);usedCodes.add(item.codes.join("-"));
 }
 const used=new Set(answer.words.flatMap(row=>[...row.word]));
 const expected=answer.alphabet.map((code,i)=>({code,letter:String.fromCharCode(65+i)})).filter(row=>used.has(row.letter)).sort((a,b)=>a.code-b.code).slice(0,s.revealed);
 if(expected.length!==s.revealed)errors.push("Insufficient distinct letters for decoder hints");
 if(JSON.stringify(data.hints)!==JSON.stringify(expected))errors.push("Incorrect decoder hints");
 return [...new Set(errors)];
}
export function generateSecretCode(settings:SecretCodeSettings,source:Entry[],seed:number){
 const s=secretCodeSettingsSchema.parse(settings);
 if(!Number.isInteger(seed)||seed< -2147483648||seed>2147483647)throw Error("Invalid Secret Code seed");
 const pool=[...new Map((source??[]).filter(e=>/^[A-Z]{3,15}$/.test(e?.normalized??"")&&e.normalized.length>=s.minLength&&e.normalized.length<=s.maxLength).map(e=>[e.normalized,e.normalized])).values()];
 if(pool.length<s.count)throw Error("Not enough distinct eligible Secret Code words");
 const rng=seeded(seed),alphabet=mix(Array.from({length:26},(_,i)=>i+1),rng),words=mix(pool,rng).slice(0,s.count);
 const items:SecretCodeItem[]=words.map((word,i)=>({number:i+1,codes:[...word].map(ch=>alphabet[ch.charCodeAt(0)-65]),checksum:checksum(word,seed,i+1)}));
 const used=new Set(words.flatMap(word=>[...word]));
 const hints=alphabet.map((code,i)=>({code,letter:String.fromCharCode(65+i)})).filter(row=>used.has(row.letter)).sort((a,b)=>a.code-b.code).slice(0,s.revealed);
 if(hints.length!==s.revealed)throw Error("Not enough distinct letters to reveal useful decoder hints");
 const data:SecretCodePayload={engine:"secret-code",version:1,seed,settings:s,items,hints};
 const answer:SecretCodeAnswer={words:words.map((word,i)=>({number:i+1,word})),alphabet};
 const problems=validateSecretCode(data,answer);if(problems.length)throw Error("Invalid generated Secret Code: "+problems.join("; "));
 const score=Math.min(100,Math.round(10+s.count*4+(8-s.revealed)*5));
 return {data,answer,difficultyScore:{score,label:score<40?"Easy":score<70?"Medium":"Hard",breakdown:{count:s.count,revealed:s.revealed}},qualityScore:100};
}
