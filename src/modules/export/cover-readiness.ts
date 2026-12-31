import {wrapDimensions} from "@/lib/cover-contract";
import type {DocumentPlan} from "@/lib/composer-contract";
import {sameInterior} from "./interior-identity";

export function coverSourceReadiness(plan:DocumentPlan,current:DocumentPlan,available:boolean){
 const matches=sameInterior(plan,current);
 let geometry=false;try{wrapDimensions(plan.width,plan.height,plan.pages.length,"white");geometry=true;}catch{}
 return {
  available,current:matches,
  printEligible:available&&matches&&plan.layout.purpose==="print"&&plan.layout.answers!=="separate"&&geometry,
  marketingEligible:available&&matches&&plan.pages.filter(p=>p.kind==="puzzles").length>=3,
  reason:!available?"Interior file missing or failed integrity checks":!matches?"Interior changed; export a new verified interior":null,
 };
}
