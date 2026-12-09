import NextAuth from "next-auth";
import {authOptions} from "@/lib/auth";
import {NextRequest} from "next/server";
import {readBoundedBody,BodyLimitError} from "@/lib/bounded-body";
import {allowAuthAttempt} from "@/lib/auth-throttle";
const handler=NextAuth(authOptions);
export {handler as GET};
export async function POST(req:NextRequest,context:{params:Promise<{nextauth:string[]}>}){
  try{
    await readBoundedBody(req.clone(),64*1024);
  }catch(error){return Response.json({error:"Invalid or oversized authentication request"},{status:error instanceof BodyLimitError?413:400});}
  if(req.nextUrl.pathname.endsWith("/callback/credentials")&&!await allowAuthAttempt("login"))return Response.json({error:"Too many sign-in attempts. Retry in one minute.",url:"/login?error=RateLimited"},{status:429,headers:{"Retry-After":"60"}});
  return handler(req,context);
}
