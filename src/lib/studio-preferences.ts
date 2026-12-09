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

export function loadProjectView(id:string):"grid"|"list"{if(!loadPreferences(id).rememberListView)return "grid";try{return localStorage.getItem("puzzleforge.project-view."+encodeURIComponent(id))==="list"?"list":"grid";}catch{return "grid";}}
export function saveProjectView(id:string,view:"grid"|"list"){if(!id||!loadPreferences(id).rememberListView)return;try{localStorage.setItem("puzzleforge.project-view."+encodeURIComponent(id),view);}catch{}}
