"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {matchesPuzzle,NAVIGATOR_PAGE_SIZE,pageForSlot,PROJECT_ZOOMS,validNavigatorState,type NavigatorSlot} from "@/lib/project-navigation";

const empty:readonly NavigatorSlot[]=[];
export function useProjectNavigator(id:string,owner:string|undefined,slots:readonly NavigatorSlot[]=empty){
 const [selected,setSelected]=useState(""),[search,setSearchValue]=useState(""),[page,setPage]=useState(1),[zoom,setZoom]=useState(100);
 const restored=useRef("");
 const key=owner?"puzzleforge.navigator:"+owner+":"+id:"";
 useEffect(()=>{
  if(!key||restored.current===key)return;
  restored.current=key;
  let saved:ReturnType<typeof validNavigatorState>={};
  try{saved=validNavigatorState(JSON.parse(sessionStorage.getItem(key)||"{}"));}catch{}
  setSearchValue(saved.search??"");setPage(saved.page??1);setZoom(saved.zoom??100);
  setSelected(new URLSearchParams(location.search).get("puzzle")??"");
 },[key]);
 useEffect(()=>{
  if(!slots.length)return;
  if(!slots.some(s=>s.id===selected)){
   const requested=new URLSearchParams(location.search).get("puzzle");
   const found=slots.find(s=>s.id===requested);
   setSelected(found?.id??slots[0].id);
   if(found){setSearchValue("");setPage(pageForSlot(slots,found.id));}
  }
 },[slots,selected]);
 useEffect(()=>{
  const pop=()=>{const requested=new URLSearchParams(location.search).get("puzzle");if(requested&&slots.some(s=>s.id===requested))setSelected(requested);};
  window.addEventListener("popstate",pop);return()=>window.removeEventListener("popstate",pop);
 },[slots]);
 useEffect(()=>{
  if(!key||restored.current!==key)return;
  try{sessionStorage.setItem(key,JSON.stringify({search,page,zoom}));}catch{}
 },[key,search,page,zoom]);
 const filtered=useMemo(()=>slots.filter(s=>matchesPuzzle(s,search)),[slots,search]);
 const pages=Math.max(1,Math.ceil(filtered.length/NAVIGATOR_PAGE_SIZE)),currentPage=Math.min(page,pages);
 function setSearch(v:string){setSearchValue(v.slice(0,120));setPage(1);}
 function select(slotId:string,clearFilter=false){
  if(!slots.some(s=>s.id===slotId))return;
  setSelected(slotId);
  if(clearFilter){setSearchValue("");setPage(pageForSlot(slots,slotId));}
  const url=new URL(location.href);url.searchParams.set("puzzle",slotId);window.history.replaceState(null,"",url);
 }
 const visible=filtered.slice((currentPage-1)*NAVIGATOR_PAGE_SIZE,currentPage*NAVIGATOR_PAGE_SIZE);
 return {selected,select,search,setSearch,page:currentPage,setPage,pages,visible,total:filtered.length,zoom,
  setZoom:(n:number)=>{if(PROJECT_ZOOMS.includes(n as typeof PROJECT_ZOOMS[number]))setZoom(n);}};
}
