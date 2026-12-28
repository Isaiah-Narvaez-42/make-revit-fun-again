import {build} from "vite";
import {resolve} from "node:path";
import {cp,writeFile} from "node:fs/promises";
import "../scripts/prepare-draco.mjs";

const outDir=resolve("out/pages");
await build({
  configFile:false,root:resolve("pages"),base:"./",publicDir:false,
  resolve:{alias:{"@":process.cwd()}},
  define:{"process.env.NODE_ENV":JSON.stringify("production"),"process.env":"{}"},
  plugins:[{name:"pages-relative-assets",enforce:"pre",transform(source,id){
    if(!id.startsWith(process.cwd()+"/")||id.includes("node_modules"))return;
    if(id.endsWith("/JoinModal.tsx")){
      // Static Pages has no player log. Keep names on this device.
      return source.replace(/fetch\("\/api\/players"[\s\S]*?catch\(\(\) => \{\}\);/,"")
        .replace("Everyone in the model will see it above your head.","Your name stays on this device.");
    }
    if(/\.[jt]sx?$/.test(id))return source.replace(/(["'`])\/(?=building-projects\/|structure-v1\.js|axe\.glb|draco\/|dino\/|mediapipe\/|models\/|cutout-cat\.png)/g,"$1./");
  }}],
  build:{outDir,emptyOutDir:true,target:"es2022",chunkSizeWarningLimit:7000}
});
for(const file of ["building-projects/riverside-school","building-projects/snowdon",
  "structure-v1.js","support-v1.js","axe.glb","cutout-cat.png","dino","draco","models","mediapipe"]){
  await cp("public/"+file,outDir+"/"+file,{recursive:true});
}
await cp("LICENSE",outDir+"/LICENSE");
await writeFile(outDir+"/.nojekyll","");
