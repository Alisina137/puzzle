import path from "node:path";import fs from "node:fs";import {fontBytes} from "./composer";
export function coverFont(style:"sans"|"serif"|"bold"){
 if(style==="sans")return fontBytes();
 const env=style==="serif"?process.env.PUZZLE_COVER_SERIF_FONT:process.env.PUZZLE_COVER_BOLD_FONT;
 const local=process.platform==="win32"?path.join(process.env.WINDIR||"C:\\Windows","Fonts",style==="serif"?"georgia.ttf":"arialbd.ttf"):style==="serif"?"/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf":"/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";
 if(env)return fontBytes(env);
 return fs.existsSync(local)?fontBytes(local):fontBytes();
}
