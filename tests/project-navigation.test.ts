import {expect,test} from "vitest";
import {matchesPuzzle,pageForSlot,slotForQuality,validNavigatorState,NAVIGATOR_PAGE_SIZE} from "@/lib/project-navigation";
const slots=Array.from({length:85},(_,i)=>({id:"link-"+i,displayNumber:i+1,puzzle:{id:"puzzle-"+i,difficulty:"Medium"},puzzleVersion:{data:{engine:"word-search",words:[i===42?"ORCHID":"ROSE"]}}}));
test("quality links resolve stable puzzle ids rather than stale display numbers",()=>{
 expect(slotForQuality(slots,"puzzle-42")).toBe("link-42");
 expect(slotForQuality([...slots].reverse(),"puzzle-42")).toBe("link-42");
 expect(slotForQuality(slots,"foreign")).toBeNull();
});
test("navigator searches and pages without changing order",()=>{
 expect(NAVIGATOR_PAGE_SIZE).toBe(40);
 expect(pageForSlot(slots,"link-42")).toBe(2);
 expect(matchesPuzzle(slots[42],"orchid")).toBe(true);
 expect(matchesPuzzle(slots[42],"puzzle 43")).toBe(true);
 expect(matchesPuzzle(slots[42],"ROSE")).toBe(false);
 expect(matchesPuzzle(slots[42],"word-search")).toBe(true);
});
test("stored view settings reject invalid values",()=>{
 expect(validNavigatorState({zoom:500,page:-3,search:"x".repeat(200)})).toEqual({search:"x".repeat(120)});
 expect(validNavigatorState({zoom:150,page:2,search:"maze"})).toEqual({zoom:150,page:2,search:"maze"});
 expect(validNavigatorState(null)).toEqual({});
});
