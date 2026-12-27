import type { MeshStandardMaterial } from "three";

const finishes: Record<string, number> = {
  "A-WALL":1, "A-FLOR":2, wood:2, "S-STRS":2, "A-ROOF":3,
  "I-WALL":4, "A-CLNG":4, glass:5, metal:3, stone:6, "S-FNDN":6, "A-COLS":6,
};
export const finishOf = (layer?:string) => finishes[layer ?? ""] ?? 0;

// Project from world coordinates so split runs and smashed edges line up.
// fwidth filters the fine joints as the camera backs away.
export const architecturalFinish: MeshStandardMaterial["onBeforeCompile"] = shader => {
  shader.uniforms.fallTime = fallTime;
  shader.uniforms.cutHeight = cutHeight;
  const vars = "uniform float cutHeight; varying vec3 vSite; varying vec3 vAxis; varying float vFinish;\n";
  shader.vertexShader = vars + "attribute float finishId; attribute vec2 fall; uniform float fallTime;\n" + shader.vertexShader.replace(
    "#include <begin_vertex>", `#include <begin_vertex>
    vSite = (modelMatrix * instanceMatrix * vec4(position,1.)).xyz;
    float bottom = instanceMatrix[3].y - abs(position.y)*instanceMatrix[1].y;
    if(vSite.y > cutHeight && bottom <= cutHeight) {
      transformed.y -= (vSite.y-cutHeight)/instanceMatrix[1].y;
      vSite.y = cutHeight;
    }
    float age = max(0., fallTime - fall.y);
    transformed.y += max(0., fall.x - 15.*age*age) / instanceMatrix[1].y;
    vAxis = abs(normal);
    vFinish = finishId;`);
  shader.fragmentShader = vars + shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
    if(vSite.y>cutHeight+.0001) discard;
    vec2 uvSite = vAxis.y > .5 ? vSite.xz : vec2(vAxis.x > .5 ? vSite.z : vSite.x,vSite.y);
    float f = floor(vFinish + .5);
    vec2 unitSize = f == 1. ? vec2(.46,.16) : f == 2. ? vec2(2.1,.19) :
      f == 3. ? vec2(.58,4.) : f == 6. ? vec2(1.25,.52) : vec2(1.2,2.8);
    vec2 tile = uvSite / unitSize;
    vec2 aa = max(fwidth(tile),vec2(.0001));
    if(f==1. || f==2. || f==6.) tile.x += mod(floor(tile.y),2.)*.5;
    vec2 edgeDist = min(fract(tile),1.-fract(tile));
    vec2 joint = 1.-smoothstep(vec2(.0),aa + .009/unitSize,edgeDist);
    float seam = max(joint.x, joint.y);
    float fade = 1.-smoothstep(.12,.85,max(aa.x,aa.y));
    float seed = fract(sin(dot(mod(floor(tile),256.),vec2(12.9898,78.233)))*43758.5453);
    vec3 base = diffuseColor.rgb;
    if(f==1.) base = mix(base*(.80+.36*seed),vec3(.62,.55,.46),seam*.72);
    if(f==2.) {
      float grain = sin(uvSite.y*185.+2.*sin(uvSite.x*4.+seed*12.));
      base *= (.82+.31*seed+.06*grain)*(1.-.42*seam);
    }
    if(f==3.) base *= 1.+.35*joint.x-.20*joint.y;
    if(f==4. && vAxis.y<.5) base *= 1.-.24*(1.-smoothstep(.08,.14,mod(vSite.y,4.)));
    if(f==5.) base = mix(base,vec3(.63,.85,.96),.20+.12*sin(uvSite.y*1.7+uvSite.x*.35));
    if(f==6.) base *= (.92+.16*seed)*(1.-.30*seam);
    diffuseColor.rgb = mix(diffuseColor.rgb,base,fade);
  `);
};

export const cutHeight = {value:1e7};

export const fallTime = {value:0};
