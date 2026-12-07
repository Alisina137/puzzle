import fs from "node:fs";
import {execFileSync} from "node:child_process";
const p=JSON.parse(fs.readFileSync("package.json","utf8"));
Object.assign(p.dependencies,{next:"16.5.1",react:"^19.2.0","react-dom":"^19.2.0","next-auth":"^4.24.10","@hookform/resolvers":"^5.2.0",zod:"4.6.7",uuid:"^11.1.1","lucide-react":"^0.468.0"});
Object.assign(p.devDependencies,{"@types/react":"^19.2.0","@types/react-dom":"^19.2.0","@types/uuid":"^9.0.8",postcss:"^8.5.23",vitest:"^4.1.12","@vitest/ui":"^4.1.12"});
delete p.dependencies["@auth/prisma-adapter"];
delete p.devDependencies["@types/iconv-lite"];
delete p.devDependencies["@types/dotenv"];
delete p.devDependencies["@types/uuid"];
p.overrides={...p.overrides,postcss:"$postcss","postcss-selector-parser":"^6.1.5","shell-quote":"^1.11.0","source-map-js":"^1.2.2",undici:"^7.30.1",uuid:"$uuid",vite:"^8.2.4"};
p.scripts.dev="next dev --webpack";
p.scripts.build="prisma generate && next build --webpack";
p.scripts.lint="eslint src --max-warnings 0";
p.devDependencies.eslint="^9.39.0";
p.devDependencies["eslint-config-next"]="16.5.1";
fs.writeFileSync("package.json",JSON.stringify(p,null,2)+"\n");
for(const file of execFileSync("git",["ls-files"],{encoding:"utf8"}).trim().split("\n")){
  if(!/^src\/.*\.(tsx?|js)$/.test(file))continue;
  let s=fs.readFileSync(file,"utf8"),before=s;
  // Next 16 route handlers receive asynchronous dynamic params.
  if(file.startsWith("src/app/api/")){
    s=s.replace(/(\{\s*params\s*\}\s*:\s*\{\s*params\s*:\s*)(\{[^{}]+\})(\s*\})/g,(_m,a,b,c)=>a.replace(/\{\s*params\s*\}/,"{ params: routeParams }")+"Promise<"+b+">"+c);
    s=s.replace(/(export async function (?:GET|POST|PUT|PATCH|DELETE)\s*\([\s\S]*?\{\s*params: routeParams\s*\}[\s\S]*?\)\s*\{)/g,"$1\n  const params = await routeParams;");
    s=s.replaceAll(".error.errors",".error.issues");
  }
  if(s!==before)fs.writeFileSync(file,s);
}
let config=fs.readFileSync("next.config.js","utf8");
config=config.replace(/  experimental: \{\s*serverComponentsExternalPackages: \["pdfkit"\],\s*\},/,"  serverExternalPackages: [\"pdfkit\"],");
config=config.replace(/  images: \{[\s\S]*?\n  \},/,"  images: { remotePatterns: [], unoptimized: true },\n  poweredByHeader: false,\n  async headers() { return [{ source: '/:path*', headers: [{key:'X-Content-Type-Options',value:'nosniff'},{key:'X-Frame-Options',value:'DENY'},{key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},{key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'}] }]; },");
fs.writeFileSync("next.config.js",config);
const ts=JSON.parse(fs.readFileSync("tsconfig.json","utf8"));
ts.compilerOptions.jsx="react-jsx";
fs.writeFileSync("tsconfig.json",JSON.stringify(ts,null,2)+"\n");
