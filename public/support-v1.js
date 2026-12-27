// Worker input uses the exact packed cell keys from voxel-pick. Neighbours
// share a face. A rigid island can rest on the ground or on another island.
const Y = 65536, X = Y * Y, BIAS = Y / 2;

const level = key => Math.floor(key / Y) % Y - BIAS;

export function gridFor(keys) {
  const n = keys.length;
  if (!n) return {address:keys, lookup:()=>-1, sx:X, sy:Y,minY:0};
  // A padded, flat grid makes a full-building flood cheap. Very sparse
  // imports can span enormous coordinates, so bound grid memory at 48 MiB.
  let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
  for (const k of keys) {
    const x=Math.floor(k/X), y=level(k), z=k%Y;
    minX=Math.min(minX,x); maxX=Math.max(maxX,x);
    minY=Math.min(minY,y); maxY=Math.max(maxY,y);
    minZ=Math.min(minZ,z); maxZ=Math.max(maxZ,z);
  }
  const row=maxZ-minZ+3, plane=row*(maxY-minY+3);
  const volume=plane*(maxX-minX+3);
  const dense=volume<=12582912;
  const sy=dense ? row : Y, sx=dense ? plane : X;

  const address=dense ? new Int32Array(n) : keys;
  const grid=dense ? new Int32Array(volume) : null;
  const sparse=new Map();
  const lookup=grid ? k => grid[k]-1 : k => sparse.get(k) ?? -1;
  for (let i=0; i<n; i++) {
    const k=keys[i];
    if (grid) {
      const offset=(Math.floor(k/X)-minX+1)*plane+(level(k)-minY+1)*row+(k%Y-minZ+1);
      address[i]=offset;
      grid[offset]=i+1;
    } else sparse.set(k,i);
  }
  return {address,lookup,sx,sy,minY};
}

export function drops(keys, ground, layout=gridFor(keys)) {
  const n=keys.length;
  const {address,lookup,sx,sy,minY}=layout;
  const neighbours=[-sx,sx,-sy,sy,-1,1];
  const labels = new Int32Array(n);
  const queue = new Int32Array(n);
  let tail = 0;
  for (let i=0;i<n;i++) {
    if (level(keys[i]) <= ground) {
      labels[i] = 1;
      queue[tail++] = i;
    }
  }
  function flood(label) {
    for (let head=0; head<tail; head++) {
      const key = address[queue[head]];
      for (const delta of neighbours) {
        const next = lookup(key + delta);
        if (next >= 0 && !labels[next]) {
          labels[next] = label;
          queue[tail++] = next;
        }
      }
    }
  }
  flood(1);
  const moving = n - tail;
  if (!moving) return new Float64Array();
  let count = 1;
  const distance = [0,0];
  const limits = new Map();
  // Bound each island's descent by its lowest cell.
  for (let i=0; i<n; i++) {
    if (labels[i]) continue;
    labels[i] = ++count;
    queue[0] = i;
    tail = 1;
    flood(count);
    let bottom = Infinity;
    for (let j=0;j<tail;j++) bottom = Math.min(bottom,level(keys[queue[j]]));
    distance.push(bottom-ground);
  }
  // For each exposed underside find the first obstacle beneath. If the
  // obstacle is also falling, the gap plus its descent bounds our motion.
  for (let i=0;i<n;i++) {
    const id = labels[i];
    if (id===1) continue;
    const height = level(keys[i])-ground;
    for (let j=1;j<=height && j<=distance[id] && j<=level(keys[i])-minY;j++) {
      const below = lookup(address[i]-j*sy);
      if (below<0) continue;
      const base = labels[below];
      if (base===1) distance[id] = j-1;
      else if (base!==id) {
        if (!limits.has(base)) limits.set(base,new Map());
        const edges = limits.get(base);
        edges.set(id,Math.min(edges.get(id) ?? Infinity,j-1));
      }
      break;
    }
  }
  const pending = Array.from(limits.keys());
  const queued = new Set(pending);
  while (pending.length) {
    const base = pending.pop();
    queued.delete(base);
    for (const [id,gap] of limits.get(base)) {
      const bound = distance[base]+gap;
      if (bound>=distance[id]) continue;
      distance[id]=bound;
      if (limits.has(id) && !queued.has(id)) {
        pending.push(id);
        queued.add(id);
      }
    }
  }
  const result = new Float64Array(moving*2);
  let p=0;
  for (let i=0;i<n;i++) if (labels[i]>1) {
    result[p++] = keys[i];
    result[p++] = distance[labels[i]];
  }
  return result;
}

if (typeof self !== "undefined" && typeof document === "undefined") {
  self.onmessage = ({data}) => {
    const result=drops(data.keys,data.ground);
    self.postMessage(result,[result.buffer]);
  };
}
