import {z} from "zod";
import {normalizeEntries,seeded,type Entry} from "./word-search";

export const scrambleSettingsSchema=z.object({
 count:z.number().int().min(4).max(20),
 minLength:z.number().int().min(3).max(16),
 maxLength:z.number().int().min(3).max(16),
 hint:z.enum(["none","first-letter","length"]).default("none"),
 caseStyle:z.enum(["upper","lower"]).default("upper")
}).strict().refine(s=>s.minLength<=s.maxLength,"Minimum length exceeds maximum length");
export type ScrambleSettings=z.infer<typeof scrambleSettingsSchema>;
export type ScrambleItem={number:number;scrambled:string;hint:string;answerChecksum:string};
export type ScramblePayload={engine:"word-scramble";version:1;seed:number;settings:ScrambleSettings;items:ScrambleItem[]};
export type ScrambleAnswer={words:{number:number;word:string}[]};
export function scramblePreset(level:string):ScrambleSettings{
 return level==="Easy"?{count:6,minLength:3,maxLength:7,hint:"first-letter",caseStyle:"upper"}:
 level==="Hard"?{count:15,minLength:5,maxLength:13,hint:"none",caseStyle:"upper"}:
 level==="Expert"?{count:20,minLength:6,maxLength:16,hint:"none",caseStyle:"upper"}:
 {count:10,minLength:4,maxLength:10,hint:"length",caseStyle:"upper"};
}
function permute<T>(items:T[],rng:()=>number){const copy=[...items];for(let i=copy.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}return copy;}
function letters(word:string){return [...word].sort().join("");}
function checksum(word:string,seed:number,number:number){let h=2166136261>>>0;for(const ch of seed+":"+number+":"+word){h^=ch.charCodeAt(0);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,"0");}
function scramble(word:string,rng:()=>number):string{
 for(let i=0;i<24;i++){const value=permute([...word],rng).join("");if(value!==word)return value;}
 // A non-uniform word with two or more distinct letters is always scrambleable.
 const index=[...word].findIndex(c=>c!==word[0]);
 if(index<0)throw new Error("Cannot scramble words with one repeated character");
 const chars=[...word];[chars[0],chars[index]]=[chars[index],chars[0]];return chars.join("");
}
export function validateScramble(data:ScramblePayload,answer:ScrambleAnswer):string[]{
 if(data?.engine!=="word-scramble"||data.version!==1||!Number.isInteger(data.seed)||!scrambleSettingsSchema.safeParse(data.settings).success)return ["Invalid Word Scramble contract"];
 const s=data.settings,errors:string[]=[];
 if(!Array.isArray(data.items)||data.items.length!==s.count||!Array.isArray(answer?.words)||answer.words.length!==s.count)return ["Word Scramble item or answer count mismatch"];
 const seen=new Set<string>(),scrambles=new Set<string>();
 for(let i=0;i<s.count;i++){
  const item=data.items[i],a=answer.words[i];
  if(!item||!a||item.number!==i+1||a.number!==i+1||typeof item.scrambled!=="string"||typeof item.hint!=="string"||typeof a.word!=="string"){errors.push("Invalid item numbering or answer");continue;}
  const w=a.word,display=item.scrambled;
  if(!/^[A-Z]{3,16}$/.test(w)||w.length<s.minLength||w.length>s.maxLength||!/^[A-Z]{3,16}$/.test(display)||letters(w)!==letters(display)||display===w)errors.push("Invalid scrambled letter permutation");
  if(new Set(w).size<2)errors.push("Unscrambleable answer");
  if(seen.has(w)||scrambles.has(display))errors.push("Duplicate answer or scrambled token");
  seen.add(w);scrambles.add(display);
  const hint=s.hint==="first-letter"?w[0]:s.hint==="length"?String(w.length):"";
  if(item.hint!==hint)errors.push("Incorrect hint");
  if(item.answerChecksum!==checksum(w,data.seed,i+1))errors.push("Canonical answer checksum mismatch");
 }
 return [...new Set(errors)];
}
export function generateScramble(settings:ScrambleSettings,source:Entry[],seed:number){
 const s=scrambleSettingsSchema.parse(settings);
 if(!Number.isInteger(seed)||seed< -2147483648||seed>2147483647)throw Error("Invalid signed seed");
 if(!Array.isArray(source))throw Error("Word source required");
 const entries=[...new Map(source.filter(v=>v&&typeof v.display==="string"&&typeof v.normalized==="string"&&
  /^[A-Z]{3,16}$/.test(v.normalized)&&v.normalized.length>=s.minLength&&v.normalized.length<=s.maxLength&&
  new Set(v.normalized).size>=2&&normalizeEntries([v.display],true).entries[0]?.normalized===v.normalized).map(v=>[letters(v.normalized),v])).values()];
 if(entries.length<s.count)throw Error("Not enough distinct eligible words for Word Scramble");
 const rng=seeded(seed),selected=permute(entries,rng).slice(0,s.count);
 const items:ScrambleItem[]=selected.map((entry,i)=>({number:i+1,scrambled:scramble(entry.normalized,rng),hint:s.hint==="first-letter"?entry.normalized[0]:s.hint==="length"?String(entry.normalized.length):"",answerChecksum:checksum(entry.normalized,seed,i+1)}));
 const answer:ScrambleAnswer={words:selected.map((entry,i)=>({number:i+1,word:entry.normalized}))};
 const data:ScramblePayload={engine:"word-scramble",version:1,seed,settings:s,items};
 const errors=validateScramble(data,answer);if(errors.length)throw Error("Generated Word Scramble is invalid: "+errors.join("; "));
 const score=Math.min(100,Math.round(s.count*2+s.maxLength*2.5+(s.hint==="none"?16:0)));
 return {data,answer,difficultyScore:{score,label:score<45?"Easy":score<75?"Medium":"Hard",breakdown:{count:s.count,maxLength:s.maxLength,hint:s.hint}},qualityScore:100};
}
