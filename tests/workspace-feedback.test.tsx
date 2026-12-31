import {afterEach,expect,test,vi} from "vitest";
import {fireEvent,render,screen} from "@testing-library/react";
import {FormIssues,issueTarget,StudioDialog,WorkspaceSkeleton,useUnsavedChanges} from "@/components/ui/WorkspaceFeedback";

afterEach(()=>{vi.restoreAllMocks();});
test("validation points to the correct field group and focuses the target",()=>{
  vi.stubGlobal("requestAnimationFrame",(fn:FrameRequestCallback)=>{fn(0);return 1;});
  const input=document.createElement("input");input.id="project-title";input.scrollIntoView=vi.fn();document.body.appendChild(input);
  const navigate=vi.fn();
  const {unmount}=render(<FormIssues issues={[{path:["title"],message:"Enter a title"}]} onNavigate={navigate}/>);
  expect(screen.getByRole("alert")).toHaveFocus();
  fireEvent.click(screen.getByRole("link",{name:"Enter a title"}));
  expect(navigate).toHaveBeenCalledWith(["title"]);expect(input).toHaveFocus();
  expect(issueTarget(["composer","size"])).toBe("project-layout");
  expect(issueTarget(["unknown"])).toBeNull();
  unmount();input.remove();vi.unstubAllGlobals();
});
test("skeleton is announced once and decorative placeholders are hidden",()=>{
  render(<WorkspaceSkeleton kind="table" label="Loading library" count={2}/>);
  const status=screen.getByRole("status",{name:"Loading library"});
  expect(status).toHaveAttribute("aria-busy","true");
  expect(status.querySelector('div[aria-hidden="true"]')?.children).toHaveLength(2);
});
test("dialog closes on cancel and restores focus",()=>{
  const show=vi.fn(function(this:HTMLDialogElement){this.open=true;});
  Object.defineProperty(HTMLDialogElement.prototype,"showModal",{configurable:true,value:show});
  Object.defineProperty(HTMLDialogElement.prototype,"close",{configurable:true,value:function(this:HTMLDialogElement){this.open=false;}});
  const close=vi.fn();
  const view=render(<><button>Open</button><StudioDialog open={false} title="Rename" onClose={close}>Content</StudioDialog></>);
  screen.getByRole("button",{name:"Open"}).focus();
  view.rerender(<><button>Open</button><StudioDialog open title="Rename" onClose={close}>Content</StudioDialog></>);
  expect(show).toHaveBeenCalledOnce();
  fireEvent(screen.getByRole("dialog"),new Event("cancel",{cancelable:true}));
  expect(close).toHaveBeenCalledOnce();
  view.rerender(<><button>Open</button><StudioDialog open={false} title="Rename" onClose={close}>Content</StudioDialog></>);
  expect(screen.getByRole("button",{name:"Open"})).toHaveFocus();
});
function Dirty({dirty}:{dirty:boolean}){useUnsavedChanges(dirty);return null;}
test("unsaved warning is removed after saving",()=>{
  const view=render(<Dirty dirty/>);
  const event=new Event("beforeunload",{cancelable:true});
  window.dispatchEvent(event);expect(event.defaultPrevented).toBe(true);
  view.rerender(<Dirty dirty={false}/>);
  const saved=new Event("beforeunload",{cancelable:true});
  window.dispatchEvent(saved);expect(saved.defaultPrevented).toBe(false);
});
