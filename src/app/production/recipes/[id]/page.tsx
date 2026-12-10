import {RecipeEditor} from "@/components/production/ProductionWorkspace";export default async function Page({params}:{params:Promise<{id:string}>}){return <RecipeEditor id={(await params).id}/>;}
