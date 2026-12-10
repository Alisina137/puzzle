import {withAuth} from "next-auth/middleware";
import {NextResponse,type NextRequest,type NextFetchEvent} from "next/server";
import {sameOrigin} from "./lib/request-policy";
const protect=withAuth({pages:{signIn:"/login"},callbacks:{authorized:({token})=>Boolean(token?.id)}});
export default function middleware(req:NextRequest,event:NextFetchEvent){
  if(req.nextUrl.pathname.startsWith("/api/")){
    if(!["GET","HEAD","OPTIONS"].includes(req.method)){
      if(!sameOrigin(req.headers.get("origin"),req.headers.get("sec-fetch-site"),process.env.NEXTAUTH_URL,req.url))return NextResponse.json({error:"Cross-origin request rejected"},{status:403});
      const size=Number(req.headers.get("content-length")||0);
      if(!Number.isFinite(size)||size<0||size>1024*1024)return NextResponse.json({error:"Request body exceeds limit"},{status:413});
    }
    const response=NextResponse.next();
    response.headers.set("Cache-Control","private, no-store");
    return response;
  }
  return protect(req as Parameters<typeof protect>[0],event);
}
export const config={matcher:["/api/:path*","/dashboard/:path*","/books/:path*","/settings/:path*","/help/:path*","/projects/:path*","/jobs/:path*","/generators/:path*","/library/:path*","/templates/:path*","/exports/:path*","/production/:path*"]};
