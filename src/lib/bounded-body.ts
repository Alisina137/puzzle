export const MAX_BODY_BYTES = 1024 * 1024;
export class BodyLimitError extends Error {
  constructor(){super("Request body exceeds limit");this.name="BodyLimitError";}
}
export async function readBoundedBody(request:Request,max=MAX_BODY_BYTES):Promise<Uint8Array<ArrayBuffer>>{
  const length=request.headers.get("content-length");
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>max))throw new BodyLimitError();
  if(!request.body)return new Uint8Array(0);
  const reader=request.body.getReader();
  const chunks:Uint8Array[]=[];let total=0;
  try {
    while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){void reader.cancel().catch(()=>{});throw new BodyLimitError();}chunks.push(value);}
    const result=new Uint8Array(total);let offset=0;
    for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.byteLength;}
    return result;
  }finally{reader.releaseLock();}
}
export async function readBoundedJson(request:Request):Promise<unknown>{
  try{return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(await readBoundedBody(request)));}
  catch(error){if(error instanceof BodyLimitError)throw error;return null;}
}
