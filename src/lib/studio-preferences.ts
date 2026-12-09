import {z} from "zod";
export const preferencesSchema=z.object({
 audience:z.enum(["","Children","Teenagers","Adults","Seniors","PuzzleEnthusiasts"]),
 pageSize:z.enum(["A4","Letter"]),
 units:z.enum(["in","mm"]),
 zoom:z.enum(["fit","100%","125%"]),
 density:z.enum(["comfortable","compact"]),
 solutionPlacement:z.enum(["back","after"]),
 rememberListView:z.boolean()
});
export type StudioPreferences=z.infer<typeof preferencesSchema>;
export const defaultPreferences:StudioPreferences={audience:"",pageSize:"A4",units:"in",zoom:"fit",density:"comfortable",solutionPlacement:"back",rememberListView:true};
const key=(id:string)=>"puzzleforge.preferences.v1."+encodeURIComponent(id);
export function loadPreferences(id:string):StudioPreferences{
 if(!id||typeof window==="undefined")return {...defaultPreferences};
 try{const value=preferencesSchema.safeParse(JSON.parse(localStorage.getItem(key(id))||"null"));return value.success?value.data:{...defaultPreferences};}catch{return {...defaultPreferences};}
}
export function savePreferences(id:string,value:StudioPreferences):boolean{
 if(!id||typeof window==="undefined")return false;
 try{localStorage.setItem(key(id),JSON.stringify(preferencesSchema.parse(value)));return true;}catch{return false;}
}
