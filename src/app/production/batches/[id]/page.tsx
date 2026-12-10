import {BatchDetail} from "@/components/production/ProductionWorkspace";export default async function Page({params}:{params:Promise<{id:string}>}){return <BatchDetail id={(await params).id}/>;}
