import {LabCatalog} from "@/components/engines/LabCatalog";
import {engineRegistry} from "@/lib/engines/registry";
import type {LabSlug} from "@/lib/lab-guidance";
export default function GeneratorsPage(){
 const engines=Object.entries(engineRegistry).map(([slug,e])=>({slug:slug as LabSlug,label:e.label,category:e.category,instructions:e.instructions}));
 return <LabCatalog engines={engines}/>;
}
