"use client";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useRouter } from "next/navigation";
import { Header } from "./Header";
import { Sidebar } from "./Sidebar";
import { Loader2 } from "lucide-react";
import {useConnectionStatus} from "@/hooks/useConnectionStatus";

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const {isLoading,isAuthenticated,user} = useAuth();
  const router = useRouter();
  const online=useConnectionStatus();
  const [collapsed,setCollapsed] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(()=>{try{setCollapsed(localStorage.getItem("puzzleforge.sidebar.collapsed")==="true");}catch{}},[]);
  useEffect(()=>{if(!isLoading&&!isAuthenticated)router.replace("/login");},[isLoading,isAuthenticated,router]);
  useEffect(()=>{
    const media=window.matchMedia("(min-width: 1280px)");
    const close=()=>{if(media.matches&&drawer.current?.open)drawer.current.close();};
    media.addEventListener("change",close);
    return ()=>media.removeEventListener("change",close);
  },[]);
  if(isLoading&&!user?.id)return <div className="flex min-h-screen items-center justify-center gap-2 text-slate-600" role="status"><Loader2 size={24} className="motion-safe:animate-spin"/> Loading workspace…</div>;
  if(!user?.id||(!isLoading&&!isAuthenticated))return null;
  const toggle=()=>{const next=!collapsed;setCollapsed(next);try{localStorage.setItem("puzzleforge.sidebar.collapsed",String(next));}catch{}};
  return <div className="studio-shell min-h-screen">
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-3">Skip to content</a>
    <aside className={"fixed inset-y-0 left-0 z-40 hidden border-r border-slate-200 xl:block "+(collapsed?"w-16":"w-[232px]")}><Sidebar collapsed={collapsed} onToggle={toggle}/></aside>
    <dialog ref={drawer} aria-label="Workspace navigation" className="fixed inset-y-0 left-0 m-0 h-full max-h-full w-72 max-w-[90vw] border-0 p-0 backdrop:bg-slate-900/50" onClose={()=>menuButton.current?.focus()} onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close();}}><Sidebar onClose={()=>drawer.current?.close()}/></dialog>
    <div className={collapsed?"xl:pl-16":"xl:pl-[232px]"}>
      <Header menuRef={menuButton} onMenuClick={()=>{if(!drawer.current?.open)drawer.current?.showModal();}}/>
      {!online&&<div className="studio-offline" role="status">You are offline. Previously loaded workspace data may be out of date; saving requires a connection.</div>}
      <main id="main-content" className="mx-auto max-w-[1600px] min-w-0 px-4 py-6 md:px-5 xl:px-8 xl:py-8" tabIndex={-1}>{children}</main>
    </div>
  </div>;
}
