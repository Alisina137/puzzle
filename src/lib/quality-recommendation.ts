import {createHash} from "node:crypto";
export function recommendationId(input:{bookId:string;revision:string;type:string;severity:string;title:string;puzzleId?:string;metadata?:unknown}):string{
 return "rec-"+createHash("sha256").update(JSON.stringify([input.bookId,input.revision,input.type,input.severity,input.title,input.puzzleId??null,input.metadata??null])).digest("hex").slice(0,32);
}
