import {isDeepStrictEqual} from "node:util";
import type {DocumentPlan} from "@/lib/composer-contract";

// Prisma/Postgres JSONB may reorder object keys, and persisted JSON omits
// undefined optional fields. Compare JSON values, not their insertion order.
// Project revision and sourceDigest are deliberately excluded: saving a
// cover changes the project's timestamp, not the measured interior.
function content(plan:DocumentPlan){
 return JSON.parse(JSON.stringify({
  title:plan.title,layout:plan.layout,width:plan.width,height:plan.height,
  pages:plan.pages,answerPages:plan.answerPages,answerRefs:plan.answerRefs,
  fontHash:plan.fontHash,profileVersion:plan.profileVersion
 }));
}
export function sameInterior(a:DocumentPlan,b:DocumentPlan){
 return a.errors.length===0&&b.errors.length===0&&isDeepStrictEqual(content(a),content(b));
}
