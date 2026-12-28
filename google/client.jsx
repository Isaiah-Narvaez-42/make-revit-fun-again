import {createRoot} from "react-dom/client";
import {Playground} from "@/components/playground/Playground";
import {DefaultLoadingManager} from "three";
DefaultLoadingManager.setURLModifier(url=>window.gameFiles[url]||url);
createRoot(document.getElementById("root")).render(<Playground/>);
