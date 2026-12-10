import {BundleEditor} from "@/components/production/ProductionWorkspace";export default async function Page({params}:{params:Promise<{id:string}>}){return <BundleEditor id={(await params).id}/>;}
