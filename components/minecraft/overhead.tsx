"use client";

import { useLayoutEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { create } from "zustand";
import { useGridPoints } from "@/lib/use-grid-points";
import { cutHeight } from "./finishes";

export const usePlan = create(() => ({ open:false, cut:100, fit:0 }));
export function togglePlan(open:boolean) {
  if (open && document.pointerLockElement) document.exitPointerLock();
  usePlan.setState({open,cut:100});
}

// Draw only the same editable meshes, using a second camera so walking can
// resume at exactly the same position and pitch.
export function OverheadCamera() {
  const { data:{points}, blockSize } = useGridPoints();
  const { gl,size,scene } = useThree();
  const fit = usePlan(s=>s.fit);
  const camera = useMemo(()=>new THREE.OrthographicCamera(),[]);
  const bounds = useMemo(()=>{
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for(const p of points) box.expandByPoint(v.set(p.x,p.y,p.z));
    return box;
  },[points]);

  useLayoutEffect(()=>{
    const center = bounds.getCenter(new THREE.Vector3());
    const span = bounds.getSize(new THREE.Vector3());
    camera.layers.set(2);
    camera.position.copy(center);
    camera.position.setY(bounds.isEmpty() ? 60 : bounds.max.y + 30);
    camera.up.set(0,0,-1);
    camera.lookAt(center);
    Object.assign(camera,{left:-size.width/2,right:size.width/2,top:size.height/2,bottom:-size.height/2,
      near:.1,far:span.y+100, zoom:.78*Math.min(size.width/(span.x+1),size.height/(span.z+1))});
    camera.updateProjectionMatrix();
    const controls = new OrbitControls(camera,gl.domElement);
    controls.target.copy(center);
    controls.enableRotate=false;
    controls.minZoom=camera.zoom/3;
    controls.maxZoom=camera.zoom*15;
    controls.screenSpacePanning=true;
    controls.mouseButtons.LEFT=THREE.MOUSE.PAN;
    controls.touches.ONE=THREE.TOUCH.PAN;
    controls.touches.TWO=THREE.TOUCH.DOLLY_PAN;
    controls.update();
    return ()=>{ controls.dispose(); cutHeight.value=1e7; };
  },[bounds,camera,fit,gl,size.width,size.height]);

  const paper = useMemo(()=>new THREE.Color("#e5e8e4"),[]);
  useFrame(()=>{
    const {cut} = usePlan.getState();
    const h = Math.max(0,bounds.max.y)+blockSize[1];
    cutHeight.value = cut===100 ? 1e7 : h*cut/100;
    renderPlan(gl,scene,camera,paper);
  },1);
  return <>
    <ambientLight intensity={1.65} onUpdate={l=>l.layers.set(2)} />
    <directionalLight position={[-5,10,4]} intensity={2} onUpdate={l=>l.layers.set(2)} />
  </>;
}

function renderPlan(gl:THREE.WebGLRenderer, scene:THREE.Scene, camera:THREE.Camera, paper:THREE.Color) {
  const bg=scene.background, fog=scene.fog;
  scene.background=paper;
  scene.fog=null;
  try { gl.render(scene,camera); }
  finally { scene.background=bg; scene.fog=fog; }
}
