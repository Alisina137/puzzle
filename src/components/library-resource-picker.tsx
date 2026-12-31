"use client";
import {useState} from "react";
import {useDebounce} from "@/hooks/useDebounce";
import {useRemote,Pager,Problem} from "@/components/projects/workspace";
type Resource={id:string;name:string;revision:number;kind:string;count:number;rights:boolean};
function useResources(ids:string[],kind=""){
 const [search,setSearch]=useState(""),[page,setPage]=useState(1);
 const term=useDebounce(search,300),q=new URLSearchParams({search:term,kind,page:String(page),source:"mine"});
 const r=useRemote<{items:Resource[];total:number}>("/api/library?"+q);
 const selected=useRemote<{items:Resource[]}>("/api/library?ids="+encodeURIComponent(ids.slice(0,20).join(",")));
 return {search,setSearch:(v:string)=>{setSearch(v);setPage(1)},page,setPage,r,selected};
}
function Search({value,onChange}:{value:string;onChange:(v:string)=>void}){
 return <label className="block text-sm">Find saved resources<input className="studio-field mt-1" value={value} onChange={e=>onChange(e.target.value)} placeholder="Search by name"/></label>;
}
export function ResourceSelect({value,onChange,rightsOnly=false}:{value:string;onChange:(id:string)=>void;rightsOnly?:boolean}){
 const p=useResources(value?[value]:[]),items=p.r.data?.items??[],selected=p.selected.data?.items.find(x=>x.id===value);
 const options=selected&&!items.some(x=>x.id===selected.id)?[selected,...items]:items;
 return <div className="space-y-2"><Search value={p.search} onChange={p.setSearch}/>
 <label className="block text-sm">Saved resource<select aria-label="Resource" className="studio-field mt-1" value={value} onChange={e=>onChange(e.target.value)}>
 <option value="">Choose saved resource</option>{value&&!selected&&!options.some(x=>x.id===value)&&<option value={value}>Selected resource (loading)</option>}
 {options.filter(x=>!rightsOnly||x.rights||x.id===value).map(x=><option key={x.id} value={x.id}>{x.name} · v{x.revision} · {x.count} words{x.rights?"":" · rights review needed"}</option>)}</select></label>
 <Problem error={p.r.error||p.selected.error} retry={p.r.refresh}/>{p.r.data&&<Pager page={p.page} total={p.r.data.total} setPage={p.setPage}/>}</div>;
}
export function ResourceChecklist({value,onChange}:{value:string[];onChange:(ids:string[])=>void}){
 const p=useResources(value,"word-lists");
 return <div className="space-y-3"><Search value={p.search} onChange={p.setSearch}/>
 <div className="space-y-2"><p className="text-sm font-medium">Selected ({value.length}/20)</p>
 {value.map(id=><div className="flex items-center gap-2 text-sm" key={id}><span>{p.selected.data?.items.find(x=>x.id===id)?.name??id}</span><button type="button" className="studio-secondary" onClick={()=>onChange(value.filter(x=>x!==id))}>Remove</button></div>)}</div>
 {p.r.data?.items.map(x=><label key={x.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.includes(x.id)} disabled={!value.includes(x.id)&&value.length>=20} onChange={e=>onChange(e.target.checked?[...value,x.id]:value.filter(id=>id!==x.id))}/>{x.name} · v{x.revision} · {x.count} words</label>)}
 <Problem error={p.r.error} retry={p.r.refresh}/>{p.r.data&&<Pager page={p.page} total={p.r.data.total} setPage={p.setPage}/>}</div>;
}
