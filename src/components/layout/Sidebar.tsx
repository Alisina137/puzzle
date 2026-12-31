"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type {MouseEvent} from "react";
import { BookOpen, LayoutDashboard, Settings, HelpCircle, Plus, X, PanelLeftClose, PanelLeftOpen, ListChecks, Puzzle, LibraryBig, LayoutTemplate, FileDown, Factory } from "lucide-react";

const items = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/projects", label: "Projects", icon: BookOpen },
  { href: "/generators", label: "Puzzle Lab", icon: Puzzle },
  { href: "/library", label: "Content Library", icon: LibraryBig },
  { href: "/templates", label: "Templates", icon: LayoutTemplate },
  { href: "/production", label: "Production", icon: Factory },
  { href: "/exports", label: "Exports", icon: FileDown },
  { href: "/jobs", label: "Jobs", icon: ListChecks },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/help", label: "Help", icon: HelpCircle },
];

export function Sidebar({ collapsed = false, onToggle, onClose,onNavigate }: { collapsed?: boolean; onToggle?: () => void; onClose?: () => void; onNavigate?:(href:string)=>void }) {
  const pathname = usePathname();
  const follow=(e:MouseEvent<HTMLAnchorElement>,href:string)=>{
    if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    if(onNavigate)onNavigate(href);else onClose?.();
  };
  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto bg-white p-3">
      <div className="flex min-h-12 items-center gap-2">
        <Link href="/dashboard" onClick={e=>follow(e,"/dashboard")} aria-label="PuzzleForge Studio dashboard" className="flex min-w-0 flex-1 items-center gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-700 font-bold text-white">PF</span>
          {!collapsed && <span className="min-w-0 font-semibold leading-tight text-slate-900">PuzzleForge<span className="block text-xs font-normal text-slate-600">Studio</span></span>}
        </Link>
        {onClose && <button type="button" onClick={onClose} aria-label="Close navigation" className="studio-icon-button"><X size={20}/></button>}
      </div>
      <Link href="/projects/new" onClick={e=>follow(e,"/projects/new")} aria-label="New book" title={collapsed ? "New book" : undefined} className={"studio-primary my-5 flex items-center justify-center gap-2 " + (collapsed ? "!px-0" : "")}><Plus size={20}/>{!collapsed && "New book"}</Link>
      <nav aria-label="Workspace" className="space-y-1">
        {items.map(({href,label,icon:Icon}) => {
          const active = (href==="/projects"&&pathname?.startsWith("/books")) || pathname === href || (href !== "/dashboard" && pathname?.startsWith(href+"/"));
          return <Link key={href} href={href} onClick={e=>follow(e,href)} aria-current={active ? "page" : undefined} aria-label={label} title={collapsed ? label : undefined} className={"flex min-h-11 items-center gap-3 rounded-lg px-2 text-sm font-medium " + (collapsed ? "justify-center " : "") + (active ? "bg-indigo-50 text-indigo-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900")}><Icon size={20} className="shrink-0"/>{!collapsed && label}</Link>;
        })}
      </nav>
      {onToggle && <button type="button" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={onToggle} className="mt-auto flex min-h-11 items-center justify-center gap-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100">{collapsed ? <PanelLeftOpen size={20}/> : <><PanelLeftClose size={20}/> Collapse</>}</button>}
    </div>
  );
}
