"use client";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useRouter,usePathname } from "next/navigation";
import { Header } from "./Header";
import { Sidebar } from "./Sidebar";
import { Loader2 } from "lucide-react";
import {useConnectionStatus} from "@/hooks/useConnectionStatus";

const sidebarKey="puzzleforge.sidebar.collapsed",sidebarEvent="puzzleforge:sidebar-preference";
let sidebarFallback=false;
function sidebarSnapshot(){try{return localStorage.getItem(sidebarKey)==="true";}catch{return sidebarFallback;}}
function subscribeSidebar(listener:()=>void){
  window.addEventListener("storage",listener);window.addEventListener(sidebarEvent,listener);
  return ()=>{window.removeEventListener("storage",listener);window.removeEventListener(sidebarEvent,listener);};
}
const serverSidebar=()=>false;
function setSidebar(value:boolean){
  sidebarFallback=value;try{localStorage.setItem(sidebarKey,String(value));}catch{}
  window.dispatchEvent(new Event(sidebarEvent));
}

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const {isLoading,isAuthenticated,user} = useAuth();
  const router = useRouter(),pathname=usePathname();
  const skipFocusRestore=useRef(false),pendingNavigation=useRef<string|null>(null),focusTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const main=useRef<HTMLElement>(null);
  useEffect(()=>{
    // Each route owns its DashboardLayout, so the old instance may unmount
    // before pathname changes. The document marker survives that transition.
    if(document.documentElement.dataset.studioFocusPath===pathname){
      delete document.documentElement.dataset.studioFocusPath;
      pendingNavigation.current=null;
      if(focusTimer.current)clearTimeout(focusTimer.current);
      requestAnimationFrame(()=>requestAnimationFrame(()=>main.current?.focus({preventScroll:true})));
    }
  },[pathname]);
  useEffect(()=>()=>{if(focusTimer.current)clearTimeout(focusTimer.current);},[]);
  const navigateFromDrawer=(href:string)=>{
    skipFocusRestore.current=true;
    if(href===pathname){
      pendingNavigation.current=null;drawer.current?.close();
      requestAnimationFrame(()=>main.current?.focus({preventScroll:true}));return;
    }
    pendingNavigation.current=href;document.documentElement.dataset.studioFocusPath=href;drawer.current?.close();
    if(focusTimer.current)clearTimeout(focusTimer.current);
    // If navigation fails or is interrupted, restore the opener rather than
    // leaving keyboard users without a focus target.
    focusTimer.current=setTimeout(()=>{
      if(pendingNavigation.current){
        pendingNavigation.current=null;delete document.documentElement.dataset.studioFocusPath;menuButton.current?.focus();
      }
    },5000);
  };
  const online=useConnectionStatus();
  const collapsed=useSyncExternalStore(subscribeSidebar,sidebarSnapshot,serverSidebar);
  const drawer = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(()=>{if(!isLoading&&!isAuthenticated)router.replace("/login");},[isLoading,isAuthenticated,router]);
  useEffect(()=>{
    const media=window.matchMedia("(min-width: 1280px)");
    const close=()=>{if(media.matches&&drawer.current?.open)drawer.current.close();};
    media.addEventListener("change",close);
    return ()=>media.removeEventListener("change",close);
  },[]);
  if(isLoading&&!user?.id)return <div className="flex min-h-screen items-center justify-center gap-2 text-slate-600" role="status"><Loader2 size={24} className="motion-safe:animate-spin"/> Loading workspace…</div>;
  if(!user?.id||(!isLoading&&!isAuthenticated))return null;
  const toggle=()=>setSidebar(!collapsed);
  return <div className="studio-shell min-h-screen">
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-3">Skip to content</a>
    <aside className={"fixed inset-y-0 left-0 z-40 hidden border-r border-slate-200 xl:block "+(collapsed?"w-16":"w-[232px]")}><Sidebar collapsed={collapsed} onToggle={toggle}/></aside>
    <dialog ref={drawer} aria-label="Workspace navigation" className="fixed inset-y-0 left-0 m-0 h-full max-h-full w-72 max-w-[90vw] border-0 p-0 backdrop:bg-slate-900/50" onClose={()=>{if(skipFocusRestore.current){skipFocusRestore.current=false;return;}menuButton.current?.focus();}} onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close();}}><Sidebar onClose={()=>drawer.current?.close()} onNavigate={navigateFromDrawer}/></dialog>
    <div className={collapsed?"xl:pl-16":"xl:pl-[232px]"}>
      <Header menuRef={menuButton} onMenuClick={()=>{if(!drawer.current?.open)drawer.current?.showModal();}}/>
      {!online&&<div className="studio-offline" role="status">You are offline. Previously loaded workspace data may be out of date; saving requires a connection.</div>}
      <main ref={main} id="main-content" className="mx-auto max-w-[1600px] min-w-0 px-4 py-6 md:px-5 xl:px-8 xl:py-8" tabIndex={-1}>{children}</main>
    </div>
  </div>;
}
