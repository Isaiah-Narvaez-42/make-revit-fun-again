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
  const vars = "varying vec3 vLocal; varying vec3 vDemand; uniform float cutHeight; varying vec3 vSite; varying vec3 vAxis; varying float vFinish;\n";
  shader.vertexShader = vars + "attribute vec4 forceData; attribute vec4 shapeData; attribute float finishId; attribute vec2 fall; uniform float fallTime;\n" + shader.vertexShader.replace(
    "#include <begin_vertex>", `#include <begin_vertex>
    vSite = (modelMatrix * instanceMatrix * vec4(position,1.)).xyz;
    float bottom = instanceMatrix[3].y - abs(position.y)*instanceMatrix[1].y;
    if(vSite.y > cutHeight && bottom <= cutHeight) {
      transformed.y -= (vSite.y-cutHeight)/instanceMatrix[1].y;
      vSite.y = cutHeight;
    }
    vDemand=vec3(forceData.xy,shapeData.w);
    vLocal=position;
    transformed.y+=dot(position.xz,forceData.zw);
    transformed.xyz+=shapeData.xyz;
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
    if(vDemand.y>1. && vDemand.z<.5){
      float crack=abs(fract(uvSite.x*4.+.07*sin(uvSite.y*110.)+.15*sin(uvSite.y*36.))-.5);
      diffuseColor.rgb*=mix(.18,1.,smoothstep(.015,.045,crack));
    }
  `).replace("#include <colorspace_fragment>", `#include <colorspace_fragment>
    if(vDemand.z>.5){
      float value=vDemand.x;
      vec3 heat=value<.25?vec3(.18,.53,1.):value<.6?vec3(.13,.83,.52):
        value<.85?vec3(1.,.86,.21):value<1.?vec3(1.,.54,.12):
        value<=1.2?vec3(1.,.22,.27):vec3(.77,.37,1.);
      if(vDemand.z>1.5){
        float t=sqrt(max(0.,value));
        heat=mix(vec3(.09,.19,.42),vec3(.08,.88,.85),min(1.,2.*t));
        heat=mix(heat,vec3(1.,.79,.19),max(0.,2.*t-1.));
      }
      if(abs(vDemand.z-4.)<.1) heat=.61+.36*cos(6.283*(value+vec3(0.,.33,.67)));
      // Fade glyphs before the shaft becomes subpixel on distant faces.
      vec3 localCell=vLocal/(2.*max(.001,dot(abs(vLocal),vAxis)));
      vec3 footprint=fwidth(localCell);
      float coverage=1.-smoothstep(.045,.105,max(footprint.x,max(footprint.y,footprint.z)));
      if(vDemand.z>5.5 && coverage>0. && value>0. && vDemand.y>0.){
        float d=floor((vDemand.z-6.)*10.+.5);
        vec3 dir=d<.5?vec3(0,-1,0):d<1.5?vec3(-1,0,0):d<2.5?vec3(1,0,0):
          d<3.5?vec3(0,0,-1):d<4.5?vec3(0,0,1):vec3(0,1,0);
        vec3 point=localCell;
        float along=dot(point,dir), side=abs(dot(point,cross(vAxis,dir)));
        if(dot(abs(dir),vAxis)<.1 && along>-.32 && along<.32 &&
          side<(along<.04?.053:(.32-along)*.85)) heat=mix(heat,vec3(1.),coverage);
      }
      if(value<0.) heat=vec3(.62,.65,.71);
      gl_FragColor.rgb=heat*dot(vAxis,vec3(.87,1.,.95));
    }
  `);
};

export const cutHeight = {value:1e7};

export const fallTime = {value:0};
