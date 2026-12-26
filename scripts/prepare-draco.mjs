// Use the decoder shipped by the installed Three.js version. A blocked CDN
// would otherwise leave the starting model suspended indefinitely.
import { copyFile, mkdir } from "node:fs/promises";

const source = new URL("../node_modules/three/examples/jsm/libs/draco/gltf/", import.meta.url);
const target = new URL("../public/draco/", import.meta.url);
await mkdir(target, { recursive: true });
for (const file of ["draco_wasm_wrapper.js", "draco_decoder.wasm", "draco_decoder.js"]) {
  await copyFile(new URL(file, source), new URL(file, target));
}
