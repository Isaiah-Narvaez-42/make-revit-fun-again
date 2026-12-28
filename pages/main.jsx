import "@/app/globals.css";
import "./pages.css";
import {createRoot} from "react-dom/client";
import {Playground} from "@/components/playground/Playground";
import {useThemeStore} from "@/components/world/themeStore";
import {Plan} from "./plan";
import {useEffect,useState,Component} from "react";


function probe(){
  try {
    const gl=document.createElement("canvas").getContext("webgl2");
    if(!gl) return "WebGL 2 is unavailable";
    if(!gl.getExtension("EXT_color_buffer_float")) useThemeStore.getState().setFast(true);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    new WebAssembly.Module(Uint8Array.of(0,97,115,109,1,0,0,0));
    return "";
  } catch { return "3D graphics or WebAssembly are unavailable"; }
}

class Boundary extends Component {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed ? <Plan reason="The 3D scene could not start" retry={this.props.retry}/> : this.props.children;}
}

function Game(){
  const [issue,setIssue]=useState(probe);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    if(issue) return;
    function problem(e){
      const message=String(e.reason?.message||e.message||"");
      if(/webgl|webassembly|wasm|failed to create.*context/i.test(message)) setIssue("3D rendering failed");
    }
    function lost(e){if(e.target.isConnected)setIssue("The graphics connection was lost");}
    window.addEventListener("unhandledrejection",problem);
    window.addEventListener("error",problem);
    document.addEventListener("webglcontextlost",lost,true);
    return ()=>{
      window.removeEventListener("unhandledrejection",problem);
      window.removeEventListener("error",problem);
      document.removeEventListener("webglcontextlost",lost,true);
    };
  },[issue]);
  function retry(){
    const message=probe();
    if(!message)useThemeStore.getState().setFast(true);
    setIssue(message);
    setAttempt(a=>a+1);
  }
  if(issue)return <Plan reason={issue} retry={retry} attempt={attempt}/>;
  return <Boundary key={attempt} retry={retry}>
    <Playground/>
    <button className="open-plan" onClick={()=>setIssue("Plan view selected")}>2D plan</button>
  </Boundary>;
}
createRoot(document.getElementById("root")).render(<Game/>);
