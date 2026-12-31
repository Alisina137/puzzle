import {expect,test,vi} from "vitest";
import {render,screen,fireEvent} from "@testing-library/react";
import {useState} from "react";
import {LabSession,LabTools} from "@/components/engines/LabSession";
import {labGuidance} from "@/lib/lab-guidance";
import {engineRegistry} from "@/lib/engines/registry";
vi.mock("lucide-react",()=>({RotateCcw:()=>null,ClipboardCheck:()=>null}));
function Probe(){const [seed,setSeed]=useState("12345");return <><h1>Lab</h1><LabTools engine="word-search"/><label>Seed<input value={seed} onChange={e=>setSeed(e.target.value)}/></label></>}
test("every released engine has editorial guidance and no extra destinations",()=>{
 expect(Object.keys(labGuidance).sort()).toEqual(Object.keys(engineRegistry).sort());
 for(const item of Object.values(labGuidance)){expect(item.summary.length).toBeGreaterThan(5);expect(item.review.length).toBeGreaterThan(20);}
});
test("reset is explicit, cancel preserves edits, confirm restores defaults and focus",()=>{
 render(<LabSession><Probe/></LabSession>);
 fireEvent.change(screen.getByLabelText("Seed"),{target:{value:"42"}});
 fireEvent.click(screen.getByRole("button",{name:"Reset lab"}));
 expect(screen.getByRole("alert")).toHaveTextContent("Saved projects are unchanged");
 fireEvent.click(screen.getByRole("button",{name:"Cancel"}));
 expect(screen.getByLabelText("Seed")).toHaveValue("42");
 expect(screen.getByRole("button",{name:"Reset lab"})).toHaveFocus();
 fireEvent.click(screen.getByRole("button",{name:"Reset lab"}));
 fireEvent.click(screen.getByRole("button",{name:"Confirm reset"}));
 expect(screen.getByLabelText("Seed")).toHaveValue("12345");
 expect(screen.getByRole("heading",{name:"Lab"})).toHaveFocus();
});
