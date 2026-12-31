import {beforeEach, afterEach, expect, test, vi} from "vitest";
import {render, screen, waitFor, act} from "@testing-library/react";

const auth=vi.hoisted(()=>({owner:"alice" as string|null}));
vi.mock("next-auth/react",()=>({
  SessionProvider:({children}:{children:React.ReactNode})=>children,
  useSession:()=>({
    data:auth.owner?{user:{id:auth.owner}}:null,
    status:auth.owner?"authenticated":"unauthenticated",
  }),
}));
import {AuthProvider} from "@/components/providers/AuthProvider";
import {jsonRequest,useRemote} from "@/components/projects/workspace";

function Probe({url="/api/projects"}:{url?:string}){
  const {data,loading,error}=useRemote<{owner:string;value:number}>(url);
  return <div>{data?data.owner+":"+data.value:loading?"loading":error||"empty"}</div>;
}
let count=0;
let fetchMock:ReturnType<typeof vi.fn>;
beforeEach(()=>{
  auth.owner="alice";count=0;
  fetchMock=vi.fn(async (_url:string,init?:RequestInit)=>{
    if(init?.method==="PATCH")return Response.json({ok:true});
    return Response.json({owner:auth.owner,value:++count});
  });
  vi.stubGlobal("fetch",fetchMock);
});
afterEach(()=>vi.unstubAllGlobals());

test("revisiting a workspace view reuses data, but a successful edit refreshes it",async()=>{
  const view=render(<AuthProvider><Probe/></AuthProvider>);
  await screen.findByText("alice:1");
  view.rerender(<AuthProvider><span>Other page</span></AuthProvider>);
  view.rerender(<AuthProvider><Probe/></AuthProvider>);
  expect(screen.getByText("alice:1")).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await act(async()=>{await jsonRequest("/api/projects/a",{method:"PATCH",body:"{}"});});
  await screen.findByText("alice:2");
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

test("switching accounts never displays the previous owner's cached data",async()=>{
  const view=render(<AuthProvider><Probe/></AuthProvider>);
  await screen.findByText("alice:1");
  auth.owner="bob";
  view.rerender(<AuthProvider><Probe/></AuthProvider>);
  expect(screen.queryByText("alice:1")).not.toBeInTheDocument();
  await screen.findByText("bob:2");
  auth.owner=null;
  view.rerender(<AuthProvider><Probe/></AuthProvider>);
  await waitFor(()=>expect(screen.queryByText("bob:2")).not.toBeInTheDocument());
});

test("failed mutations do not invalidate successful reads",async()=>{
  render(<AuthProvider><Probe/></AuthProvider>);
  await screen.findByText("alice:1");
  fetchMock.mockResolvedValueOnce(Response.json({error:"Denied"},{status:403}));
  await expect(jsonRequest("/api/projects/a",{method:"PATCH",body:"{}"})).rejects.toThrow("Denied");
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test("read deadlines abort stalled requests and release timers after completion",async()=>{
 const {readDeadline}=await import("@/components/projects/workspace");
 vi.useFakeTimers();
 try{
  const parent=new AbortController(),deadline=readDeadline(parent.signal,25000);
  vi.advanceTimersByTime(25000);
  expect(deadline.signal.aborted).toBe(true);
  deadline.dispose();
  const finished=readDeadline(parent.signal,25000);
  finished.dispose();vi.advanceTimersByTime(25000);
  expect(finished.signal.aborted).toBe(false);
  parent.abort();expect(finished.signal.aborted).toBe(false);
 }finally{vi.useRealTimers();}
});
