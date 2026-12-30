"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { signOut } from "next-auth/react";
import { Menu, HelpCircle, LogOut } from "lucide-react";
import { useState, type RefObject } from "react";

export function Header({ onMenuClick, menuRef }: { onMenuClick?: () => void; menuRef?: RefObject<HTMLButtonElement|null> }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState(false);
  const title = pathname === "/dashboard" ? "Dashboard" : pathname === "/books/new" || pathname === "/projects/new" ? "New book" : pathname?.startsWith("/books") || pathname?.startsWith("/projects") ? "Projects" : pathname?.startsWith("/generators") ? "Puzzle Lab" : pathname?.startsWith("/library") ? "Content Library" : pathname?.startsWith("/templates") ? "Templates" : pathname?.startsWith("/exports") ? "Exports" : pathname?.startsWith("/jobs") ? "Jobs" : pathname?.startsWith("/production") ? "Production" : pathname === "/settings" ? "Settings" : pathname?.startsWith("/help") ? "Help" : "Workspace";
  return <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 sm:px-5">
    <div className="flex min-w-0 items-center gap-2">
      <button type="button" aria-label="Open navigation" ref={menuRef} onClick={onMenuClick} className="studio-icon-button xl:hidden"><Menu size={22}/></button>
      <Link href="/dashboard" className="hidden text-sm text-slate-600 sm:inline">Workspace</Link><span className="hidden text-slate-400 sm:inline" aria-hidden="true">/</span><span className="truncate text-sm font-semibold text-slate-900">{title}</span>
    </div>
    <div className="flex shrink-0 items-center gap-1 sm:gap-3">
      <Link href="/help" aria-label="Help" className="studio-icon-button"><HelpCircle size={20}/></Link>
      <Link href="/settings" className="hidden max-w-40 truncate text-sm text-slate-700 sm:block" title={user?.name || user?.email || "Settings"}>{user?.name || user?.email || "Settings"}</Link>
      <button type="button" disabled={busy} aria-label="Sign out" className="studio-icon-button" onClick={async()=>{setBusy(true);setError(false);try{await signOut({callbackUrl:"/login"});}catch{setBusy(false);setError(true);}}}><LogOut size={20}/></button>
      {error && <span role="alert" className="text-xs text-red-700">Sign-out failed. Retry.</span>}
    </div>
  </header>;
}
