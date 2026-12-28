// Private Apps Script deployment. Keep the web app restricted to MYSELF.
const assets = /* DRIVE_ASSETS */ {};
function doGet() {
  return HtmlService.createHtmlOutput(page_())
    .setTitle("Make Revit Fun Again")
    .addMetaTag("viewport","width=device-width, initial-scale=1, viewport-fit=cover");
}
function gameAsset(name) {
  if(typeof name!=="string" || !Object.prototype.hasOwnProperty.call(assets,name)) throw Error("Unknown asset");
  return DriveApp.getFileById(assets[name][0]).getBlob().getDataAsString();
}
function page_() {
  const sums={};
  Object.keys(assets).forEach(key=>sums[key]=assets[key][1]);
  return `<!doctype html><html><head><style>
    body{margin:0;background:#f7f7f4;color:#202347;font:16px system-ui}
    #launch{display:grid;place-content:center;min-height:100dvh;text-align:center;padding:0 20px}
    #launch strong{font-size:25px}#launch p{color:#575687}
    progress{accent-color:#514bc4;margin:auto}
    :root{--font-fredoka:Fredoka;--font-dm-sans:"DM Sans"}
  </style></head><body><div id="root"><div id="launch"><strong>Make Revit Fun Again</strong>
    <p id="message">Opening your private playground…</p><progress></progress></div></div>
  <script>
    const checksums=${JSON.stringify(sums)};
    const files=window.gameFiles=Object.create(null);
    const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
    const url=(data,type)=>URL.createObjectURL(new Blob([data],{type}));
    async function asset(name){
      const encoded=await new Promise((ok,fail)=>google.script.run.withSuccessHandler(ok).withFailureHandler(fail).gameAsset(name));
      const data=bytes(encoded);
      const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",data));
      if(Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("")!==checksums[name]) throw Error("Game file changed. Refresh or rebuild.");
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip")));
    }
    const models=new Map();
    window.gameLayer=async path=>{
      const [,folder,model,file]=path.split("/");
      if(!models.has(model)) {
        models.clear();
        models.set(model,asset(model).then(r=>r.json()).catch(e=>{models.delete(model);throw e}));
      }
      return (await models.get(model))[file];
    };
    window.gameVision=async kit=>{
      const get=async path=>{
        if(!files[path]){
          const r=await asset(path.split("/").pop());
          files[path]=url(await r.blob(),path.endsWith(".js")?"text/javascript":path.endsWith(".wasm")?"application/wasm":"application/octet-stream");
        }
        return files[path];
      };
      [kit.wasmLoaderPath,kit.wasmBinaryPath]=await Promise.all([kit.wasmLoaderPath,kit.wasmBinaryPath,"/models/gesture_recognizer.task","/models/face_landmarker.task"].map(get));
    };
    async function start(){
      const {js,css,files:media}=await (await asset("game")).json();
      for(const [path,data] of Object.entries(media)){
        files[path]=url(bytes(data),path.endsWith(".js")?"text/javascript":path.endsWith(".png")?"image/png":"application/octet-stream");
      }
      const style=document.createElement("style");style.textContent=css;document.head.append(style);
      const script=document.createElement("script");script.textContent=js;document.body.append(script);
    }
    function error(e){
      const m=document.getElementById("message");
      if(m){m.textContent=e.message||"Could not open the game. Reload to retry.";document.querySelector("progress")?.remove();}
    }
    window.addEventListener("error",error);
    start().catch(error);
  </script></body></html>`;
}
