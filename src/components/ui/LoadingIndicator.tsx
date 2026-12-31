export function LoadingIndicator({label="Loading…",compact=false}:{label?:string;compact?:boolean}){
 return <div role="status" aria-live="polite" className={"studio-loading "+(compact?"studio-loading-compact":"")}>
  <span className="studio-spinner" aria-hidden="true"/><span>{label}</span>
 </div>;
}
