// Build an isolated, browser-only version for Google Apps Script HTML Service.
import {build} from "vite";
import {readFileSync as read, readdirSync as ls, writeFileSync, mkdirSync} from "node:fs";
import {gzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
const out="out/google";
mkdirSync(out,{recursive:true});
const manifest={};
function pack(id,content){
  const compressed=gzipSync(content,{level:9});
  const hash=createHash("sha256").update(compressed).digest("hex");
  writeFileSync(out+"/"+id+".txt",compressed.toString("base64"));
  manifest[id]=hash;
}
for(const name of ["riverside-school","snowdon"]){
  const path="public/building-projects/"+name;
  const layers={};
  for(const file of ls(path)) layers[file]=JSON.parse(read(path+"/"+file)).points;
  pack(name,JSON.stringify(layers));
}
const files={};
for(const name of ["axe.glb","cutout-cat.png",...["dino","draco"].flatMap(dir=>ls("public/"+dir).map(f=>dir+"/"+f))]){
  files["/"+name]=read("public/"+name).toString("base64");
}
const worker=read("public/support-v1.js","utf8").split('if (typeof self')[0].replaceAll('export function','function')+
  read("public/structure-v1.js","utf8").replace(/^import .*$/m,"").replace("const Y=65536;","").replaceAll('export function','function');
new Function(worker);
files["/structure-v1.js"]=Buffer.from(worker).toString("base64");
const html=read(".next/server/app/index.html","utf8");
const css=[...html.matchAll(/href="\/([^"]+)\.css"/g)].map(m=>m[1]).filter(s=>s.startsWith("_next/static/")).map(s=>
  read(".next/"+s.slice(6)+".css","utf8").replace(/url\(\.\.\/media\/([^)]+\.woff2)\)/g,(_,f)=>"url(data:font/woff2;base64,"+read(".next/static/media/"+f).toString("base64")+")")).join("\n");
if(!css.includes(".playground")) throw Error("Build Next.js before packaging");
const result=await build({configFile:false,publicDir:false,resolve:{alias:{"@":process.cwd()}},
 define:{"process.env.NODE_ENV":JSON.stringify("production"),"process.env":'{}'},
 plugins:[{name:"private-drive",enforce:"pre",transform(source,id){
   if(id.endsWith(".css"))return {code:"",map:null};
   if(id.endsWith("/Cube.tsx"))return source.replace('"/structure-v1.js?v=2"','window.gameFiles["/structure-v1.js"]');
   if(id.endsWith("/use-grid-points.ts"))return source.replace("const response = await fetch(layer.file);","if(layer.file.startsWith('/building-projects/')) return window.gameLayer(layer.file); const response = await fetch(layer.file);");
   if(id.endsWith("/dinoStore.ts"))return source.replace(/"(\/dino\/[^"]+\.png)"/g,"window.gameFiles[$&]");
   if(id.endsWith("/JoinModal.tsx"))return source.replace(/fetch\("\/api\/players"[\s\S]*?catch\(\(\) => \{\}\);/,"");
   if(id.endsWith("/GestureTracker.tsx"))return source.replace('const make = async','await window.gameVision(fileset); const make = async').replace(/modelAssetPath: "([^"]+)"/g,'modelAssetPath: window.gameFiles["$1"]');
 }}],build:{write:false,target:"es2022",lib:{entry:resolve("google/client.jsx"),name:"PrivateGame",formats:["iife"]},minify:true,rolldownOptions:{output:{codeSplitting:false}}}});
const js=result[0].output.find(f=>f.type==="chunk").code;
new Function(js);
pack("game",JSON.stringify({js,files,css}));
for(const name of [...ls("public/mediapipe/wasm").map(f=>"mediapipe/wasm/"+f),...ls("public/models").map(f=>"models/"+f)]){
 pack(name.split("/").pop(),read("public/"+name));
}
writeFileSync(out+"/manifest.json",JSON.stringify(manifest));
