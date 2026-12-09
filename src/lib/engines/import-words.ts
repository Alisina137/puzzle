export function importWords(text:string,csv=false):string[]{
 const raw=text.replace(/^\uFEFF/,"");if(!csv)return raw.replace(/\r\n/g,"\n").replace(/\n$/,"").split("\n");
 const rows:string[][]=[];let row:string[]=[],cell="",quoted=false,closed=false;
 for(let i=0;i<raw.length;i++){const c=raw[i];if(quoted){if(c==='"'){if(raw[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}if(c==='"'&&!cell&&!closed){quoted=true;continue;}if(c===","){row.push(cell);cell="";closed=false;continue;}if(c==="\n"||c==="\r"){if(c==="\r"&&raw[i+1]==="\n")i++;row.push(cell);rows.push(row);row=[];cell="";closed=false;continue;}if(closed||c==='"')throw Error("Malformed CSV");cell+=c;}
 if(quoted)throw Error("Unclosed CSV quote");if(cell||row.length){row.push(cell);rows.push(row);}if(rows[0]?.[0].trim().toLowerCase()==="word")rows.shift();return rows.map(r=>r[0]??"");
}