// Private workspace responses stay in memory, never in browser storage.
export const STUDIO_MUTATION_EVENT = "puzzleforge:workspace-mutated";
export const studioQueryKey = (owner: string | null, url: string) => ["studio", owner, url] as const;
export const isMutationMethod = (method?: string) => ["POST", "PUT", "PATCH", "DELETE"].includes((method ?? "GET").toUpperCase());

// Notify only after a successful write. Legacy book screens also use this
// wrapper so their changes invalidate the same in-memory workspace views.
export async function workspaceFetch(input:RequestInfo|URL,init?:RequestInit):Promise<Response>{
  const response=await fetch(input,init);
  const method=init?.method??(typeof Request!=="undefined"&&input instanceof Request?input.method:undefined);
  if(response.ok&&isMutationMethod(method)&&typeof window!=="undefined"){
    window.dispatchEvent(new Event(STUDIO_MUTATION_EVENT));
  }
  return response;
}
