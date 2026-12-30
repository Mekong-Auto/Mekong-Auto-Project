import * as THREE from 'three';
import type { ShowroomCarSpec, ShowroomPanelKey } from './showroomCatalog';

interface ClipVertex {
  p: THREE.Vector3;
  n: THREE.Vector3;
  uv: THREE.Vector2;
}

interface ClipRegion {
  key: ShowroomPanelKey;
  box?: THREE.Box3;
  planes: THREE.Plane[];
  testTri?: (v0: ClipVertex, v1: ClipVertex, v2: ClipVertex) => boolean;
}

export interface ArticulatedPanel {
  key: ShowroomPanelKey;
  label: string;
  pivot: THREE.Group;
  axis: 'x' | 'y' | 'z';
  maxAngle: number;
  mode: 'rotate' | 'slide';
  slideVec: THREE.Vector3 | null;
  basePos: THREE.Vector3;
  openTarget: number;
  openCurrent: number;
  native: boolean;
  meshes: THREE.Mesh[];
}

export interface RigWheelAssembly {
  steerPivot: THREE.Group;
  spinPivot: THREE.Group;
  isFront: boolean;
  radius: number;
  center: THREE.Vector3;
  meshes: THREE.Mesh[];
}

export interface RigSteeringAssembly {
  pivot: THREE.Group;
  axis: THREE.Vector3;
  baseQuat: THREE.Quaternion;
  meshes: THREE.Mesh[];
}

export interface RigLightMatEntry {
  mat: THREE.MeshStandardMaterial;
  defaultEmissive: THREE.Color;
  baseIntensity: number;
}

export interface RigDynamicLights {
  group: THREE.Group;
  spotL: THREE.SpotLight;
  spotR: THREE.SpotLight;
  beamL: THREE.Mesh;
  beamR: THREE.Mesh;
  beamMat: THREE.ShaderMaterial;
  tailL: THREE.PointLight;
  tailR: THREE.PointLight;
  turnL: THREE.PointLight;
  turnR: THREE.PointLight;
  dispose: () => void;
}

export interface VehicleRig {
  panels: Record<ShowroomPanelKey, ArticulatedPanel | null>;
  bodyRoot: THREE.Group | null;
  wheels: Record<'FL' | 'FR' | 'RL' | 'RR', RigWheelAssembly | null>;
  steering: RigSteeringAssembly | null;
  lightMats: {
    drl: RigLightMatEntry[];
    head: RigLightMatEntry[];
    tail: RigLightMatEntry[];
    turnL: RigLightMatEntry[];
    turnR: RigLightMatEntry[];
    cabin: RigLightMatEntry[];
  };
  dynamicLights: RigDynamicLights | null;
  capabilities: {
    nativeDoors: boolean;
    nativeTrunk: boolean;
    nativeHood: boolean;
    hasSunroof: boolean;
    isPickup: boolean;
    wheelCount: number;
    hasSteering: boolean;
  };
}

interface LightOrigSnapshot {
  emissive: THREE.Color;
  intensity: number;
  color: THREE.Color | null;
}

// ============================================================================
// 1. EXACT 3D SUTHERLAND-HODGMAN GEOMETRY CLIPPER
//    Splits a welded body mesh along exact world-space planes with smooth
//    interpolated position, normal & UV attributes (pixel-identical when closed).
// ============================================================================
function readVertex(
  geo: THREE.BufferGeometry,
  idx: number,
  matWorld: THREE.Matrix4,
  normMat: THREE.Matrix3,
): ClipVertex {
  const posAttr = geo.attributes.position;
  const nrmAttr = geo.attributes.normal;
  const uvAttr = geo.attributes.uv;

  const p = new THREE.Vector3().fromBufferAttribute(posAttr, idx).applyMatrix4(matWorld);
  const n = nrmAttr
    ? new THREE.Vector3().fromBufferAttribute(nrmAttr, idx).applyMatrix3(normMat).normalize()
    : new THREE.Vector3(0, 1, 0);
  const uv = uvAttr
    ? new THREE.Vector2(uvAttr.getX(idx), uvAttr.getY(idx))
    : new THREE.Vector2(0, 0);
  return { p, n, uv };
}

function lerpVertex(a: ClipVertex, b: ClipVertex, t: number): ClipVertex {
  const n = new THREE.Vector3().lerpVectors(a.n, b.n, t);
  if (n.lengthSq() > 1e-8) n.normalize();
  return {
    p: new THREE.Vector3().lerpVectors(a.p, b.p, t),
    n,
    uv: new THREE.Vector2().lerpVectors(a.uv, b.uv, t),
  };
}

function splitPolygonByPlane(
  poly: ClipVertex[],
  plane: THREE.Plane,
): { inside: ClipVertex[]; outside: ClipVertex[] } {
  const EPS = 1e-5;
  const inside: ClipVertex[] = [];
  const outside: ClipVertex[] = [];
  const len = poly.length;
  if (len < 3) return { inside, outside };

  for (let i = 0; i < len; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % len];
    const da = plane.distanceToPoint(a.p);
    const db = plane.distanceToPoint(b.p);
    const aIn = da >= -EPS;

    if (aIn) inside.push(a);
    else outside.push(a);

    if ((da > EPS && db < -EPS) || (da < -EPS && db > EPS)) {
      const t = da / (da - db);
      const mid = lerpVertex(a, b, THREE.MathUtils.clamp(t, 0, 1));
      inside.push(mid);
      outside.push(mid);
    }
  }
  return { inside, outside };
}

function pushPolyAsTris(poly: ClipVertex[], bucket: ClipVertex[]) {
  for (let i = 1; i + 1 < poly.length; i++) {
    bucket.push(poly[0], poly[i], poly[i + 1]);
  }
}

function buildGeometryFromWorldVerts(
  verts: ClipVertex[],
  invWorld: THREE.Matrix4,
  invNormMat: THREE.Matrix3,
): THREE.BufferGeometry | null {
  if (verts.length < 3) return null;
  const count = verts.length;
  const pos = new Float32Array(count * 3);
  const nrm = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const tp = new THREE.Vector3();
  const tn = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    const v = verts[i];
    tp.copy(v.p).applyMatrix4(invWorld);
    tn.copy(v.n).applyMatrix3(invNormMat);
    if (tn.lengthSq() > 1e-8) tn.normalize();
    pos[i * 3] = tp.x;
    pos[i * 3 + 1] = tp.y;
    pos[i * 3 + 2] = tp.z;
    nrm[i * 3] = tn.x;
    nrm[i * 3 + 1] = tn.y;
    nrm[i * 3 + 2] = tn.z;
    uv[i * 2] = v.uv.x;
    uv[i * 2 + 1] = v.uv.y;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

// Zero-allocation scratch vectors for fast AABB triangle reject & raw wheel splitting
const _srP0 = new THREE.Vector3();
const _srP1 = new THREE.Vector3();
const _srP2 = new THREE.Vector3();
const _srLp = new THREE.Vector3();
const _srLn = new THREE.Vector3();

function pushRawTriFromGeo(
  geo: THREE.BufferGeometry,
  i0: number,
  i1: number,
  i2: number,
  outPos: number[],
  outNrm: number[],
  outUv: number[],
) {
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  outPos.push(
    pos.getX(i0), pos.getY(i0), pos.getZ(i0),
    pos.getX(i1), pos.getY(i1), pos.getZ(i1),
    pos.getX(i2), pos.getY(i2), pos.getZ(i2),
  );
  if (nrm) {
    outNrm.push(
      nrm.getX(i0), nrm.getY(i0), nrm.getZ(i0),
      nrm.getX(i1), nrm.getY(i1), nrm.getZ(i1),
      nrm.getX(i2), nrm.getY(i2), nrm.getZ(i2),
    );
  } else {
    outNrm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  if (uv) {
    outUv.push(
      uv.getX(i0), uv.getY(i0),
      uv.getX(i1), uv.getY(i1),
      uv.getX(i2), uv.getY(i2),
    );
  } else {
    outUv.push(0, 0, 0, 0, 0, 0);
  }
}

function buildGeometryFromRawArrays(
  posArr: number[],
  nrmArr: number[],
  uvArr: number[],
): THREE.BufferGeometry | null {
  if (posArr.length < 9) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(posArr), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrmArr), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvArr), 2));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function pushWorldVertsToRaw(
  verts: ClipVertex[],
  invWorld: THREE.Matrix4,
  invNormMat: THREE.Matrix3,
  outPos: number[],
  outNrm: number[],
  outUv: number[],
) {
  for (let i = 0; i < verts.length; i += 1) {
    const v = verts[i];
    _srLp.copy(v.p).applyMatrix4(invWorld);
    _srLn.copy(v.n).applyMatrix3(invNormMat);
    if (_srLn.lengthSq() > 1e-8) _srLn.normalize();
    outPos.push(_srLp.x, _srLp.y, _srLp.z);
    outNrm.push(_srLn.x, _srLn.y, _srLn.z);
    outUv.push(v.uv.x, v.uv.y);
  }
}

function clipMeshIntoPanels(
  mesh: THREE.Mesh,
  regions: ClipRegion[],
): Map<ShowroomPanelKey, THREE.Mesh> {
  const geo = mesh.geometry;
  if (!geo || !geo.attributes?.position) return new Map();

  mesh.updateWorldMatrix(true, false);
  const matWorld = mesh.matrixWorld;
  const invWorld = matWorld.clone().invert();
  const normMat = new THREE.Matrix3().getNormalMatrix(matWorld);
  const invNormMat = new THREE.Matrix3().getNormalMatrix(invWorld);

  const posAttr = geo.attributes.position;
  const index = geo.index;
  const triCount = index ? index.count / 3 : posAttr.count / 3;
  if (triCount < 10) return new Map();

  const meshBox = new THREE.Box3().setFromObject(mesh);
  const activeRegions = regions.filter((r) => !r.box || meshBox.intersectsBox(r.box));
  if (activeRegions.length === 0) return new Map();

  // Compute combined AABB across all activeRegions for instant zero-allocation rejection of ~80-95% triangles!
  const unionBox = new THREE.Box3();
  let hasAllBoxes = true;
  for (const r of activeRegions) {
    if (r.box) unionBox.union(r.box);
    else hasAllBoxes = false;
  }
  const uMinX = unionBox.min.x;
  const uMaxX = unionBox.max.x;
  const uMinY = unionBox.min.y;
  const uMaxY = unionBox.max.y;
  const uMinZ = unionBox.min.z;
  const uMaxZ = unionBox.max.z;

  const buckets = new Map<ShowroomPanelKey, ClipVertex[]>();
  for (const r of activeRegions) buckets.set(r.key, []);
  const remPos: number[] = [];
  const remNrm: number[] = [];
  const remUv: number[] = [];
  const remScratch: ClipVertex[] = [];

  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

    if (hasAllBoxes) {
      _srP0.set(posAttr.getX(i0), posAttr.getY(i0), posAttr.getZ(i0)).applyMatrix4(matWorld);
      _srP1.set(posAttr.getX(i1), posAttr.getY(i1), posAttr.getZ(i1)).applyMatrix4(matWorld);
      _srP2.set(posAttr.getX(i2), posAttr.getY(i2), posAttr.getZ(i2)).applyMatrix4(matWorld);
      if (
        (_srP0.x < uMinX && _srP1.x < uMinX && _srP2.x < uMinX) ||
        (_srP0.x > uMaxX && _srP1.x > uMaxX && _srP2.x > uMaxX) ||
        (_srP0.y < uMinY && _srP1.y < uMinY && _srP2.y < uMinY) ||
        (_srP0.y > uMaxY && _srP1.y > uMaxY && _srP2.y > uMaxY) ||
        (_srP0.z < uMinZ && _srP1.z < uMinZ && _srP2.z < uMinZ) ||
        (_srP0.z > uMaxZ && _srP1.z > uMaxZ && _srP2.z > uMaxZ)
      ) {
        pushRawTriFromGeo(geo, i0, i1, i2, remPos, remNrm, remUv);
        continue;
      }
    }

    const v0 = readVertex(geo, i0, matWorld, normMat);
    const v1 = readVertex(geo, i1, matWorld, normMat);
    const v2 = readVertex(geo, i2, matWorld, normMat);

    let remPolys: ClipVertex[][] = [[v0, v1, v2]];
    let touched = false;

    for (const r of activeRegions) {
      if (remPolys.length === 0) break;
      if (r.testTri && !r.testTri(v0, v1, v2)) continue;

      const nextRem: ClipVertex[][] = [];
      for (const poly of remPolys) {
        if (r.box) {
          let minX = Infinity;
          let maxX = -Infinity;
          let minY = Infinity;
          let maxY = -Infinity;
          let minZ = Infinity;
          let maxZ = -Infinity;
          for (const v of poly) {
            if (v.p.x < minX) minX = v.p.x;
            if (v.p.x > maxX) maxX = v.p.x;
            if (v.p.y < minY) minY = v.p.y;
            if (v.p.y > maxY) maxY = v.p.y;
            if (v.p.z < minZ) minZ = v.p.z;
            if (v.p.z > maxZ) maxZ = v.p.z;
          }
          const overlaps =
            maxX >= r.box.min.x &&
            minX <= r.box.max.x &&
            maxY >= r.box.min.y &&
            minY <= r.box.max.y &&
            maxZ >= r.box.min.z &&
            minZ <= r.box.max.z;
          if (!overlaps) {
            nextRem.push(poly);
            continue;
          }
        }

        let curIn = poly;
        const outsidePieces: ClipVertex[][] = [];
        for (const plane of r.planes) {
          if (curIn.length < 3) break;
          const res = splitPolygonByPlane(curIn, plane);
          if (res.outside.length >= 3) outsidePieces.push(res.outside);
          curIn = res.inside;
        }
        if (curIn.length >= 3) {
          touched = true;
          const targetBucket = buckets.get(r.key);
          if (targetBucket) pushPolyAsTris(curIn, targetBucket);
          for (const op of outsidePieces) nextRem.push(op);
        } else {
          nextRem.push(poly);
        }
      }
      remPolys = nextRem;
    }

    if (!touched) {
      pushRawTriFromGeo(geo, i0, i1, i2, remPos, remNrm, remUv);
    } else if (remPolys.length > 0) {
      remScratch.length = 0;
      for (const poly of remPolys) pushPolyAsTris(poly, remScratch);
      pushWorldVertsToRaw(remScratch, invWorld, invNormMat, remPos, remNrm, remUv);
    }
  }

  let anyExtracted = false;
  for (const verts of buckets.values()) {
    if (verts.length >= 90) {
      anyExtracted = true;
      break;
    }
  }
  if (!anyExtracted) return new Map();

  const created = new Map<ShowroomPanelKey, THREE.Mesh>();
  const parent = mesh.parent;
  if (!parent) return created;

  for (const [key, verts] of buckets.entries()) {
    if (verts.length < 90) {
      pushWorldVertsToRaw(verts, invWorld, invNormMat, remPos, remNrm, remUv);
      continue;
    }
    const subGeo = buildGeometryFromWorldVerts(verts, invWorld, invNormMat);
    if (!subGeo) continue;
    const subMesh = new THREE.Mesh(subGeo, mesh.material);
    subMesh.name = `${mesh.name}_${key}`;
    subMesh.position.copy(mesh.position);
    subMesh.quaternion.copy(mesh.quaternion);
    subMesh.scale.copy(mesh.scale);
    subMesh.castShadow = mesh.castShadow;
    subMesh.receiveShadow = mesh.receiveShadow;
    subMesh.userData._synthesizedPanel = key;
    parent.add(subMesh);
    created.set(key, subMesh);
  }

  if (created.size > 0) {
    const remGeo = buildGeometryFromRawArrays(remPos, remNrm, remUv);
    if (remGeo) {
      mesh.geometry.dispose();
      mesh.geometry = remGeo;
    } else {
      mesh.visible = false;
      mesh.userData._fullyReplaced = true;
    }
  }

  return created;
}

function makeBoxPlanes(box: THREE.Box3): THREE.Plane[] {
  return [
    new THREE.Plane(new THREE.Vector3(1, 0, 0), -box.min.x),
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), box.max.x),
    new THREE.Plane(new THREE.Vector3(0, 1, 0), -box.min.y),
    new THREE.Plane(new THREE.Vector3(0, -1, 0), box.max.y),
    new THREE.Plane(new THREE.Vector3(0, 0, 1), -box.min.z),
    new THREE.Plane(new THREE.Vector3(0, 0, -1), box.max.z),
  ];
}

// ============================================================================
// 2. EXACT QUADRANT WHEEL SPLITTER (Zero-Cut Disjoint Wheel Separation!)
// ============================================================================
type WheelQuadKey = 'FL' | 'FR' | 'RL' | 'RR';

function splitMultiWheelMesh(
  mesh: THREE.Mesh,
  carCenter: THREE.Vector3,
  frontDirZ: number,
): Partial<Record<WheelQuadKey, THREE.Mesh>> | null {
  const geo = mesh.geometry;
  if (!geo || !geo.attributes?.position || !mesh.parent) return null;

  mesh.updateWorldMatrix(true, false);
  const mb = new THREE.Box3().setFromObject(mesh);
  const ms = mb.getSize(new THREE.Vector3());

  const spansX = mb.min.x < carCenter.x - 0.15 && mb.max.x > carCenter.x + 0.15;
  const spansZ = mb.min.z < carCenter.z - 0.35 && mb.max.z > carCenter.z + 0.35;
  if (!spansX && !spansZ && ms.x < 1.0 && ms.z < 1.3) return null;

  const m = mesh.matrixWorld.elements;
  const posAttr = geo.attributes.position;
  const index = geo.index;
  const triCount = index ? index.count / 3 : posAttr.count / 3;
  const quads: Record<WheelQuadKey, { pos: number[]; nrm: number[]; uv: number[] }> = {
    FL: { pos: [], nrm: [], uv: [] },
    FR: { pos: [], nrm: [], uv: [] },
    RL: { pos: [], nrm: [], uv: [] },
    RR: { pos: [], nrm: [], uv: [] },
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

    const x0 = posAttr.getX(i0), y0 = posAttr.getY(i0), z0 = posAttr.getZ(i0);
    const x1 = posAttr.getX(i1), y1 = posAttr.getY(i1), z1 = posAttr.getZ(i1);
    const x2 = posAttr.getX(i2), y2 = posAttr.getY(i2), z2 = posAttr.getZ(i2);
    const wx = ((m[0] * (x0 + x1 + x2) + m[4] * (y0 + y1 + y2) + m[8] * (z0 + z1 + z2)) / 3) + m[12];
    const wz = ((m[2] * (x0 + x1 + x2) + m[6] * (y0 + y1 + y2) + m[10] * (z0 + z1 + z2)) / 3) + m[14];

    const isLeft = wx >= carCenter.x;
    const isFront = (wz - carCenter.z) * frontDirZ >= 0;
    const q = quads[`${isFront ? 'F' : 'R'}${isLeft ? 'L' : 'R'}` as WheelQuadKey];
    pushRawTriFromGeo(geo, i0, i1, i2, q.pos, q.nrm, q.uv);
  }

  const nonEmpty = (Object.entries(quads) as Array<[WheelQuadKey, { pos: number[]; nrm: number[]; uv: number[] }]>).filter(
    ([, arr]) => arr.pos.length >= 36,
  );
  if (nonEmpty.length <= 1) return null;

  const created: Partial<Record<WheelQuadKey, THREE.Mesh>> = {};
  const parent = mesh.parent;
  for (const [qKey, arr] of nonEmpty) {
    const subGeo = buildGeometryFromRawArrays(arr.pos, arr.nrm, arr.uv);
    if (!subGeo) continue;
    const subMesh = new THREE.Mesh(subGeo, mesh.material);
    subMesh.name = `${mesh.name}_${qKey}`;
    subMesh.position.copy(mesh.position);
    subMesh.quaternion.copy(mesh.quaternion);
    subMesh.scale.copy(mesh.scale);
    subMesh.castShadow = mesh.castShadow;
    subMesh.receiveShadow = mesh.receiveShadow;
    parent.add(subMesh);
    created[qKey] = subMesh;
  }

  mesh.visible = false;
  mesh.userData._fullyReplaced = true;
  mesh.geometry.dispose();
  mesh.geometry = new THREE.BufferGeometry();
  return created;
}

// ============================================================================
// 3. WORLD-SPACE PIVOT HELPERS
// ============================================================================
function createWorldPivot(root: THREE.Object3D, name: string, worldPos: THREE.Vector3): THREE.Group {
  root.updateMatrixWorld(true);
  const pivot = new THREE.Group();
  pivot.name = name;
  const localPos = root.worldToLocal(worldPos.clone());
  pivot.position.copy(localPos);
  root.add(pivot);
  pivot.updateMatrixWorld(true);
  return pivot;
}

function attachMeshesToPivot(pivot: THREE.Object3D, meshes: THREE.Mesh[]) {
  const unique = new Set(meshes.filter((m) => m && m.parent && !m.userData._fullyReplaced));
  for (const m of unique) {
    pivot.attach(m);
  }
}

// ============================================================================
// 4. VEHICLE ARTICULATION, WHEEL, STEERING & LIGHTING RIG BUILDER
// ============================================================================
export function buildVehicleRig(
  root: THREE.Object3D,
  carBox: THREE.Box3,
  carCenter: THREE.Vector3,
  carSize: THREE.Vector3,
  frontDirZ: number,
  carConfig: ShowroomCarSpec,
): VehicleRig {
  const rig: VehicleRig = {
    panels: {
      hood: null,
      trunk: null,
      doorFL: null,
      doorFR: null,
      doorRL: null,
      doorRR: null,
      sunroof: null,
    },
    bodyRoot: null,
    wheels: { FL: null, FR: null, RL: null, RR: null },
    steering: null,
    lightMats: {
      drl: [],
      head: [],
      tail: [],
      turnL: [],
      turnR: [],
      cabin: [],
    },
    dynamicLights: null,
    capabilities: {
      nativeDoors: false,
      nativeTrunk: false,
      nativeHood: false,
      hasSunroof: false,
      isPickup: carConfig.id === 'hilux_2026',
      wheelCount: 0,
      hasSteering: false,
    },
  };

  const carId = carConfig.id;
  const allMeshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && !o.userData._fullyReplaced) allMeshes.push(o);
  });

  // A. Detect engine bay bounds from Mech_Eng_*
  const engBox = new THREE.Box3();
  for (const m of allMeshes) {
    const ln = (m.name || '').toLowerCase();
    if (ln.startsWith('mech_eng_')) engBox.expandByObject(m);
  }

  // B. Identify native doors, trunk, hood, sunroof & steering by model
  const nativeBuckets: Record<ShowroomPanelKey | 'steering', THREE.Mesh[]> = {
    doorFL: [],
    doorFR: [],
    doorRL: [],
    doorRR: [],
    trunk: [],
    hood: [],
    sunroof: [],
    steering: [],
  };

  function getAncestorNames(obj: THREE.Object3D): string {
    const names: string[] = [];
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== root) {
      if (cur.name) names.push(cur.name.toLowerCase());
      cur = cur.parent;
    }
    return names.join(' ');
  }

  for (const m of allMeshes) {
    const ln = (m.name || '').toLowerCase();
    const anc = getAncestorNames(m);
    if (ln.startsWith('mech_')) continue;

    // 1. Steering wheel detection
    if (
      anc.includes('steeringwheel') ||
      anc.includes('steering_wheel') ||
      ln.includes('int_steeringwheel') ||
      ln.includes('steering_speedo') ||
      ln.includes('_v3_sw_') ||
      ln.includes('cc26_sw_') ||
      ln.includes('f13_pro_sw_')
    ) {
      if (!ln.includes('stalk') && !ln.includes('column')) {
        nativeBuckets.steering.push(m);
        continue;
      }
    }

    // 2. Native doors / boot / sunroof by model
    if (carId === 'fortuner_2025') {
      if (anc.includes('door_fl')) {
        nativeBuckets.doorFL.push(m);
        continue;
      }
      if (anc.includes('door_fr')) {
        nativeBuckets.doorFR.push(m);
        continue;
      }
      if (anc.includes('door_rl')) {
        nativeBuckets.doorRL.push(m);
        continue;
      }
      if (anc.includes('door_rr')) {
        nativeBuckets.doorRR.push(m);
        continue;
      }
      if (anc.includes('bootdoor')) {
        nativeBuckets.trunk.push(m);
        continue;
      }
    } else if (carId === 'camry_2025') {
      if (ln.startsWith('camry_ex_fl_door')) {
        nativeBuckets.doorFL.push(m);
        continue;
      }
      if (ln.startsWith('camry_ex_fr_door')) {
        nativeBuckets.doorFR.push(m);
        continue;
      }
      if (ln.startsWith('camry_ex_rl_door')) {
        nativeBuckets.doorRL.push(m);
        continue;
      }
      if (ln.startsWith('camry_ex_rr_door')) {
        nativeBuckets.doorRR.push(m);
        continue;
      }
      if (ln.startsWith('camry_ex_boot_door')) {
        nativeBuckets.trunk.push(m);
        continue;
      }
      if (ln.startsWith('moon_door')) {
        nativeBuckets.sunroof.push(m);
        continue;
      }
    } else if (carId === 'hilux_2026') {
      if (ln.startsWith('body_tailgatepanel') || anc.includes('body_tailgatepanel')) {
        nativeBuckets.trunk.push(m);
        continue;
      }
    }
  }

  rig.capabilities.nativeDoors = nativeBuckets.doorFL.length > 0 && nativeBuckets.doorFR.length > 0;
  rig.capabilities.nativeTrunk = nativeBuckets.trunk.length > 0;
  rig.capabilities.nativeHood = nativeBuckets.hood.length > 0;
  rig.capabilities.hasSunroof = nativeBuckets.sunroof.length > 0;

  // C. Exact Sutherland-Hodgman clipping for welded hood / trunk / side doors
  const halfX = carSize.x * 0.5;
  const halfZ = carSize.z * 0.5;
  const minY = carBox.min.y;
  const H = carSize.y;
  const f = frontDirZ;

  const clipRegions: ClipRegion[] = [];

  if (nativeBuckets.hood.length === 0) {
    const hoodW = engBox.isEmpty()
      ? halfX * 0.62
      : Math.min(halfX * 0.64, (engBox.max.x - engBox.min.x) * 0.54);
    const hoodYMin = engBox.isEmpty()
      ? minY + H * 0.46
      : Math.max(minY + H * 0.45, engBox.max.y - 0.05);
    const hoodYMax = minY + H * 0.8;
    const zNear =
      carCenter.z +
      f * halfZ * (carId.includes('fortuner') || carId.includes('hilux') ? 0.43 : 0.45);
    const zFar = carCenter.z + f * halfZ * 0.88;
    const hBox = new THREE.Box3(
      new THREE.Vector3(carCenter.x - hoodW, hoodYMin, Math.min(zNear, zFar)),
      new THREE.Vector3(carCenter.x + hoodW, hoodYMax, Math.max(zNear, zFar)),
    );
    clipRegions.push({
      key: 'hood',
      box: hBox,
      planes: makeBoxPlanes(hBox),
      testTri: (v0, v1, v2) => (v0.n.y + v1.n.y + v2.n.y) / 3 > 0.38,
    });
  }

  if (carId === 'hilux_2026') {
    const tW = halfX * 0.82;
    const tYMin = minY + H * 0.37;
    const tYMax = minY + H * 0.74;
    const zNear = carCenter.z - f * halfZ * 0.915;
    const zFar = carCenter.z - f * halfZ * 1.02;
    const tBox = new THREE.Box3(
      new THREE.Vector3(carCenter.x - tW, tYMin, Math.min(zNear, zFar)),
      new THREE.Vector3(carCenter.x + tW, tYMax, Math.max(zNear, zFar)),
    );
    clipRegions.push({
      key: 'trunk',
      box: tBox,
      planes: makeBoxPlanes(tBox),
      testTri: () => true,
    });
  } else if (nativeBuckets.trunk.length === 0) {
    const isHatch =
      carId === 'veloz_2022' ||
      carId === 'corolla_cross_2026' ||
      carId === 'innova_zenix_2023';
    const tW = halfX * 0.64;
    const tYMin = minY + H * (isHatch ? 0.34 : 0.48);
    const tYMax = minY + H * (isHatch ? 0.92 : 0.76);
    const zNear = carCenter.z - f * halfZ * (isHatch ? 0.74 : 0.66);
    const zFar = carCenter.z - f * halfZ * 0.99;
    const tBox = new THREE.Box3(
      new THREE.Vector3(carCenter.x - tW, tYMin, Math.min(zNear, zFar)),
      new THREE.Vector3(carCenter.x + tW, tYMax, Math.max(zNear, zFar)),
    );
    clipRegions.push({
      key: 'trunk',
      box: tBox,
      planes: makeBoxPlanes(tBox),
      testTri: (v0, v1, v2) => {
        const ny = (v0.n.y + v1.n.y + v2.n.y) / 3;
        const nz = ((v0.n.z + v1.n.z + v2.n.z) / 3) * -f;
        return ny > 0.18 || nz > 0.3;
      },
    });
  }

  if (!rig.capabilities.nativeDoors) {
    const isPickup = carId === 'hilux_2026';
    const dYMin = minY + H * 0.19;
    const dYMax = minY + H * 0.92;
    const xInner = halfX * 0.56;
    const xOuter = halfX * 1.05;
    const fZ0 = isPickup ? -0.02 : -0.08;
    const fZ1 = isPickup ? 0.4 : 0.37;
    const rZ0 = isPickup ? -0.34 : -0.5;
    const rZ1 = isPickup ? -0.03 : -0.09;

    const makeDoorRegion = (
      key: 'doorFL' | 'doorFR' | 'doorRL' | 'doorRR',
      isLeft: boolean,
      zA: number,
      zB: number,
    ): ClipRegion => {
      const zMin = Math.min(carCenter.z + f * halfZ * zA, carCenter.z + f * halfZ * zB);
      const zMax = Math.max(carCenter.z + f * halfZ * zA, carCenter.z + f * halfZ * zB);
      const xMin = isLeft ? carCenter.x + xInner : carCenter.x - xOuter;
      const xMax = isLeft ? carCenter.x + xOuter : carCenter.x - xInner;
      const dBox = new THREE.Box3(
        new THREE.Vector3(xMin, dYMin, zMin),
        new THREE.Vector3(xMax, dYMax, zMax),
      );
      return {
        key,
        box: dBox,
        planes: makeBoxPlanes(dBox),
        testTri: (v0, v1, v2) => {
          const nx = (v0.n.x + v1.n.x + v2.n.x) / 3;
          const ny = (v0.n.y + v1.n.y + v2.n.y) / 3;
          return Math.abs(nx) > 0.25 || Math.abs(ny) < 0.72;
        },
      };
    };

    clipRegions.push(
      makeDoorRegion('doorFL', true, fZ0, fZ1),
      makeDoorRegion('doorFR', false, fZ0, fZ1),
      makeDoorRegion('doorRL', true, rZ0, rZ1),
      makeDoorRegion('doorRR', false, rZ0, rZ1),
    );
  }

  const clippedBuckets: Record<ShowroomPanelKey, THREE.Mesh[]> = {
    hood: [],
    trunk: [],
    doorFL: [],
    doorFR: [],
    doorRL: [],
    doorRR: [],
    sunroof: [],
  };

  if (clipRegions.length > 0) {
    const claimedNative = new Set<THREE.Mesh>([
      ...nativeBuckets.doorFL,
      ...nativeBuckets.doorFR,
      ...nativeBuckets.doorRL,
      ...nativeBuckets.doorRR,
      ...nativeBuckets.trunk,
      ...nativeBuckets.hood,
      ...nativeBuckets.sunroof,
      ...nativeBuckets.steering,
    ]);

    for (const m of allMeshes) {
      if (claimedNative.has(m)) continue;
      const ln = (m.name || '').toLowerCase();
      if (ln.startsWith('mech_')) continue;

      const mats = (Array.isArray(m.material) ? m.material : [m.material]).filter(Boolean);
      const mStr = `${ln} ${mats.map((x) => (x.name || '').toLowerCase()).join(' ')}`;

      if (
        mStr.includes('wheel') ||
        mStr.includes('tire') ||
        mStr.includes('tyre') ||
        mStr.includes('rim') ||
        mStr.includes('brake') ||
        mStr.includes('caliper') ||
        mStr.includes('seat') ||
        mStr.includes('dash') ||
        mStr.includes('console') ||
        mStr.includes('carpet') ||
        mStr.includes('pedal') ||
        mStr.includes('steering') ||
        mStr.includes('headliner') ||
        mStr.includes('cluster') ||
        mStr.includes('carplay') ||
        mStr.includes('exhaust') ||
        mStr.includes('underbody') ||
        mStr.includes('chassis') ||
        mStr.includes('plate') ||
        mStr.includes('wiper') ||
        mStr.includes('cowl')
      ) {
        continue;
      }

      if (!rig.capabilities.nativeDoors) {
        if (/door_?fl|doorcard_fl|doortrim_fl/.test(ln)) {
          clippedBuckets.doorFL.push(m);
          continue;
        }
        if (/door_?fr|doorcard_fr|doortrim_fr/.test(ln)) {
          clippedBuckets.doorFR.push(m);
          continue;
        }
        if (/door_?rl|doorcard_rl|doortrim_rl/.test(ln)) {
          clippedBuckets.doorRL.push(m);
          continue;
        }
        if (/door_?rr|doorcard_rr|doortrim_rr/.test(ln)) {
          clippedBuckets.doorRR.push(m);
          continue;
        }
      }

      const hasPaintMat = mats.some((mat) => carConfig.paintMats.includes(mat.name));
      const isPaintOrShell =
        hasPaintMat ||
        mStr.includes('body') ||
        mStr.includes('bed_tub') ||
        mStr.includes('badge_hilux') ||
        mStr.includes('glass') ||
        mStr.includes('window') ||
        mStr.includes('trim') ||
        mStr.includes('black') ||
        mStr.includes('chrome') ||
        ln.startsWith('object_');
      if (!isPaintOrShell) continue;

      const meshRegions = clipRegions.filter((r) => {
        if (r.key === 'hood') {
          return (
            hasPaintMat ||
            ((ln.includes('body') || ln.startsWith('object_')) &&
              !mStr.includes('glass') &&
              !mStr.includes('window') &&
              !mStr.includes('trim') &&
              !mStr.includes('black') &&
              !mStr.includes('chrome') &&
              !mStr.includes('grille') &&
              !mStr.includes('lamp') &&
              !mStr.includes('light'))
          );
        }
        if (r.key === 'trunk') {
          if (carId === 'hilux_2026') {
            return (
              ln.startsWith('body_paint') ||
              ln.startsWith('bed_tub') ||
              ln.startsWith('badge_hilux')
            );
          }
          if (
            mStr.includes('headlight') ||
            mStr.includes('windshield') ||
            mStr.includes('grille')
          ) {
            return false;
          }
        }
        return true;
      });
      if (meshRegions.length === 0) continue;

      const splitMap = clipMeshIntoPanels(m, meshRegions);
      for (const [k, subMesh] of splitMap.entries()) {
        clippedBuckets[k].push(subMesh);
      }
    }
  }

  const finalPanels: Record<ShowroomPanelKey, THREE.Mesh[]> = {
    hood: nativeBuckets.hood.length > 0 ? nativeBuckets.hood : clippedBuckets.hood,
    trunk:
      carId === 'hilux_2026'
        ? [...nativeBuckets.trunk, ...clippedBuckets.trunk]
        : nativeBuckets.trunk.length > 0
          ? nativeBuckets.trunk
          : clippedBuckets.trunk,
    doorFL: nativeBuckets.doorFL.length > 0 ? nativeBuckets.doorFL : clippedBuckets.doorFL,
    doorFR: nativeBuckets.doorFR.length > 0 ? nativeBuckets.doorFR : clippedBuckets.doorFR,
    doorRL: nativeBuckets.doorRL.length > 0 ? nativeBuckets.doorRL : clippedBuckets.doorRL,
    doorRR: nativeBuckets.doorRR.length > 0 ? nativeBuckets.doorRR : clippedBuckets.doorRR,
    sunroof: nativeBuckets.sunroof,
  };

  // D. Rig all 4 wheels (Quadrant Split + Front Steering Knuckle + Axle Spin)
  const wheelCandidates: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.userData._fullyReplaced) return;
    const ln = (o.name || '').toLowerCase();
    if (
      ln.startsWith('mech_') ||
      ln.includes('pedal') ||
      ln.includes('steering') ||
      ln.includes('sw_')
    ) {
      return;
    }
    const anc = getAncestorNames(o);
    const mats = (Array.isArray(o.material) ? o.material : [o.material]).filter(Boolean);
    const mStr = `${ln} ${anc} ${mats.map((m) => (m.name || '').toLowerCase()).join(' ')}`;
    if (
      mStr.includes('wheel') ||
      mStr.includes('tire') ||
      mStr.includes('tyre') ||
      mStr.includes('rim') ||
      mStr.includes('caliper') ||
      mStr.includes('calliper') ||
      mStr.includes('rotor') ||
      mStr.includes('brake_disc') ||
      mStr.includes('brakedisc') ||
      /\bbrake_(fl|fr|rl|rr|front|rear)\b/.test(ln) ||
      /\bbrakes\b/.test(mStr) ||
      ln.includes('alloyschrome')
    ) {
      if (
        ln.includes('door') ||
        ln.includes('boot') ||
        ln.includes('body') ||
        ln.includes('carbody') ||
        ln.includes('light') ||
        ln.includes('badge')
      ) {
        return;
      }
      wheelCandidates.push(o);
    }
  });

  const wheelGroups: Record<WheelQuadKey, { spin: THREE.Mesh[]; caliper: THREE.Mesh[] }> = {
    FL: { spin: [], caliper: [] },
    FR: { spin: [], caliper: [] },
    RL: { spin: [], caliper: [] },
    RR: { spin: [], caliper: [] },
  };

  for (const wm of wheelCandidates) {
    const ln = (wm.name || '').toLowerCase();
    const mats = (Array.isArray(wm.material) ? wm.material : [wm.material]).filter(Boolean);
    const mStr = `${ln} ${mats.map((m) => (m.name || '').toLowerCase()).join(' ')}`;
    const isCaliper = mStr.includes('caliper') || mStr.includes('calliper');

    const split = splitMultiWheelMesh(wm, carCenter, frontDirZ);
    if (split) {
      for (const [qKey, subM] of Object.entries(split) as Array<[WheelQuadKey, THREE.Mesh]>) {
        wheelGroups[qKey][isCaliper ? 'caliper' : 'spin'].push(subM);
      }
    } else {
      const wb = new THREE.Box3().setFromObject(wm);
      const wc = wb.getCenter(new THREE.Vector3());
      if (wc.y > minY + H * 0.48) continue;
      const isLeft = wc.x >= carCenter.x;
      const isFront = (wc.z - carCenter.z) * frontDirZ >= 0;
      const qKey = `${isFront ? 'F' : 'R'}${isLeft ? 'L' : 'R'}` as WheelQuadKey;
      wheelGroups[qKey][isCaliper ? 'caliper' : 'spin'].push(wm);
    }
  }

  const allWheelMeshes = new Set<THREE.Mesh>();
  for (const qKey of ['FL', 'FR', 'RL', 'RR'] as const) {
    const g = wheelGroups[qKey];
    if (g.spin.length === 0) continue;

    const wb = new THREE.Box3();
    g.spin.forEach((m) => wb.expandByObject(m));
    const wc = wb.getCenter(new THREE.Vector3());
    const ws = wb.getSize(new THREE.Vector3());
    const radius = Math.max(0.24, Math.min(0.48, ws.y * 0.5));

    const steerPivot = createWorldPivot(root, `Rig_WheelSteer_${qKey}`, wc);
    const spinPivot = new THREE.Group();
    spinPivot.name = `Rig_WheelSpin_${qKey}`;
    steerPivot.add(spinPivot);
    steerPivot.updateMatrixWorld(true);

    attachMeshesToPivot(steerPivot, g.caliper);
    attachMeshesToPivot(spinPivot, g.spin);

    g.spin.forEach((m) => allWheelMeshes.add(m));
    g.caliper.forEach((m) => allWheelMeshes.add(m));

    rig.wheels[qKey] = {
      steerPivot,
      spinPivot,
      isFront: qKey.startsWith('F'),
      radius,
      center: wc.clone(),
      meshes: [...g.spin, ...g.caliper],
    };
    rig.capabilities.wheelCount++;
  }

  // E. Create suspension body root (everything above wheels rides on springs)
  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'Rig_SuspensionBody';
  root.add(bodyRoot);
  bodyRoot.updateMatrixWorld(true);

  const wheelSteerSet = new Set<THREE.Object3D>(
    Object.values(rig.wheels)
      .filter((w): w is RigWheelAssembly => w !== null)
      .map((w) => w.steerPivot),
  );
  const rootDirectChildren = [...root.children].filter(
    (c) => c !== bodyRoot && !wheelSteerSet.has(c),
  );
  for (const child of rootDirectChildren) {
    bodyRoot.attach(child);
  }
  rig.bodyRoot = bodyRoot;
  bodyRoot.updateMatrixWorld(true);

  // F. Create hinge pivots for doors, hood, trunk, sunroof & steering wheel
  function rigHingePanel(
    key: ShowroomPanelKey,
    meshes: THREE.Mesh[],
    label: string,
    computePivotAndAxis: (b: THREE.Box3) => {
      pivotPos: THREE.Vector3;
      axis: 'x' | 'y' | 'z';
      maxAngle: number;
      mode?: 'rotate' | 'slide';
      slideVec?: THREE.Vector3 | null;
    },
  ): ArticulatedPanel | null {
    const clean = meshes.filter((m) => m && !allWheelMeshes.has(m) && !m.userData._fullyReplaced);
    if (clean.length === 0) return null;
    const b = new THREE.Box3();
    clean.forEach((m) => b.expandByObject(m));
    if (b.isEmpty()) return null;

    const {
      pivotPos,
      axis,
      maxAngle,
      mode = 'rotate',
      slideVec = null,
    } = computePivotAndAxis(b);
    const pivot = createWorldPivot(bodyRoot, `Rig_Panel_${key}`, pivotPos);
    attachMeshesToPivot(pivot, clean);

    return {
      key,
      label,
      pivot,
      axis,
      maxAngle,
      mode,
      slideVec,
      basePos: pivot.position.clone(),
      openTarget: 0,
      openCurrent: 0,
      native:
        (key === 'hood' && rig.capabilities.nativeHood) ||
        (key === 'trunk' && rig.capabilities.nativeTrunk) ||
        (key.startsWith('door') && rig.capabilities.nativeDoors) ||
        key === 'sunroof',
      meshes: clean,
    };
  }

  rig.panels.hood = rigHingePanel('hood', finalPanels.hood, 'Nắp ca-pô', (b) => {
    const c = b.getCenter(new THREE.Vector3());
    const hingeZ = f > 0 ? b.min.z + 0.03 : b.max.z - 0.03;
    const hingeY = b.max.y - 0.04;
    return {
      pivotPos: new THREE.Vector3(c.x, hingeY, hingeZ),
      axis: 'x',
      maxAngle: -f * THREE.MathUtils.degToRad(48),
    };
  });

  rig.panels.trunk = rigHingePanel(
    'trunk',
    finalPanels.trunk,
    rig.capabilities.isPickup ? 'Bửng thùng sau' : 'Cốp sau',
    (b) => {
      const c = b.getCenter(new THREE.Vector3());
      if (rig.capabilities.isPickup) {
        return {
          pivotPos: new THREE.Vector3(c.x, b.min.y + 0.03, c.z),
          axis: 'x',
          maxAngle: -f * THREE.MathUtils.degToRad(88),
        };
      }
      const hingeZ = f > 0 ? b.max.z - 0.04 : b.min.z + 0.04;
      const hingeY = b.max.y - 0.03;
      const isTallLiftgate = b.max.y - b.min.y > carSize.y * 0.34;
      return {
        pivotPos: new THREE.Vector3(c.x, hingeY, hingeZ),
        axis: 'x',
        maxAngle: f * THREE.MathUtils.degToRad(isTallLiftgate ? 76 : 62),
      };
    },
  );

  const makeDoorCfg = (isLeft: boolean) => (b: THREE.Box3) => {
    const c = b.getCenter(new THREE.Vector3());
    const hingeZ = f > 0 ? b.max.z - 0.05 : b.min.z + 0.05;
    const hingeX = isLeft ? b.max.x - 0.06 : b.min.x + 0.06;
    return {
      pivotPos: new THREE.Vector3(hingeX, c.y, hingeZ),
      axis: 'y' as const,
      maxAngle: (isLeft ? -f : f) * THREE.MathUtils.degToRad(62),
    };
  };

  rig.panels.doorFL = rigHingePanel('doorFL', finalPanels.doorFL, 'Cửa lái', makeDoorCfg(true));
  rig.panels.doorFR = rigHingePanel('doorFR', finalPanels.doorFR, 'Cửa phụ', makeDoorCfg(false));
  rig.panels.doorRL = rigHingePanel('doorRL', finalPanels.doorRL, 'Sau trái', makeDoorCfg(true));
  rig.panels.doorRR = rigHingePanel('doorRR', finalPanels.doorRR, 'Sau phải', makeDoorCfg(false));

  if (finalPanels.sunroof.length > 0) {
    rig.panels.sunroof = rigHingePanel('sunroof', finalPanels.sunroof, 'Cửa sổ trời', (b) => ({
      pivotPos: b.getCenter(new THREE.Vector3()),
      axis: 'z',
      maxAngle: 0,
      mode: 'slide',
      slideVec: new THREE.Vector3(0, 0.035, -f * 0.42),
    }));
  }

  if (nativeBuckets.steering.length > 0) {
    const sb = new THREE.Box3();
    nativeBuckets.steering.forEach((m) => sb.expandByObject(m));
    if (!sb.isEmpty()) {
      const sc = sb.getCenter(new THREE.Vector3());
      const sp = createWorldPivot(bodyRoot, 'Rig_SteeringWheel', sc);
      attachMeshesToPivot(sp, nativeBuckets.steering);
      const colAxis = new THREE.Vector3(
        0,
        Math.sin(THREE.MathUtils.degToRad(22)),
        f * Math.cos(THREE.MathUtils.degToRad(22)),
      ).normalize();
      rig.steering = {
        pivot: sp,
        axis: colAxis,
        baseQuat: sp.quaternion.clone(),
        meshes: nativeBuckets.steering,
      };
      rig.capabilities.hasSteering = true;
    }
  }

  // G. Classify car lighting materials cleanly without tainting shared trims
  const clonedTurnPairs = new Map<
    THREE.MeshStandardMaterial,
    { L: THREE.MeshStandardMaterial; R: THREE.MeshStandardMaterial }
  >();
  const frontHeadlampPositions: THREE.Vector3[] = [];

  function recordLightMat(
    bucket: RigLightMatEntry[],
    mat: THREE.MeshStandardMaterial,
    defaultEmissiveHex: number,
    baseIntensity = 1.0,
  ) {
    if (!mat.emissive) return;
    if (!mat.userData._lightOrig) {
      const snap: LightOrigSnapshot = {
        emissive: mat.emissive.clone(),
        intensity: mat.emissiveIntensity ?? 1.0,
        color: mat.color ? mat.color.clone() : null,
      };
      mat.userData._lightOrig = snap;
    }
    if (!bucket.some((x) => x.mat === mat)) {
      bucket.push({ mat, defaultEmissive: new THREE.Color(defaultEmissiveHex), baseIntensity });
    }
  }

  function isNonLampMaterial(mn: string): boolean {
    if (
      /(led|emiss|glow|drl|signal|indicator|tail|head|fog|lamp|lens|chmsl|brake_?light|screen|cluster|carplay|dome|ambient|in_light|door_light|light_)/.test(
        mn,
      )
    ) {
      if (
        /(trim_|paint|carpaint|tailgate|plastic|rubber|leather|carpet|underbody|tire|wheel|caliper|disc|rotor)/.test(
          mn,
        )
      ) {
        return true;
      }
      return false;
    }
    return true;
  }

  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.userData._fullyReplaced) return;
    const mb = new THREE.Box3().setFromObject(o);
    const mc = mb.getCenter(new THREE.Vector3());
    const mats = (Array.isArray(o.material) ? o.material : [o.material]).filter(Boolean);

    for (let mi = 0; mi < mats.length; mi++) {
      const rawMat = mats[mi];
      if (!(rawMat instanceof THREE.MeshStandardMaterial)) continue;
      const m = rawMat;
      const mn = (m.name || '').toLowerCase();

      if (isNonLampMaterial(mn)) {
        if (
          !(
            m.emissive &&
            m.emissive.r + m.emissive.g + m.emissive.b > 0.25 &&
            !mn.includes('eng') &&
            !mn.includes('paint') &&
            !mn.includes('trim')
          )
        ) {
          continue;
        }
      }

      if (/(turn|indicator|signal|amber|orange_glass|lensamber|ind_tail)/.test(mn)) {
        const isLeft = mc.x >= carCenter.x;
        let pair = clonedTurnPairs.get(m);
        if (!pair) {
          const mL = m.clone();
          const mR = m.clone();
          pair = { L: mL, R: mR };
          clonedTurnPairs.set(m, pair);
          recordLightMat(rig.lightMats.turnL, mL, 0xff8c00, 1.0);
          recordLightMat(rig.lightMats.turnR, mR, 0xff8c00, 1.0);
        }
        if (Array.isArray(o.material)) o.material[mi] = isLeft ? pair.L : pair.R;
        else o.material = isLeft ? pair.L : pair.R;
        continue;
      }

      if (
        /(cluster|carplay|touchscreen|dash_screen|seat_screen|screenoled|domelamp|domelight|maplamp|ambient|in_light|door_light|ecoled|screen_emissive|led_diffuser)/.test(
          mn,
        )
      ) {
        recordLightMat(rig.lightMats.cabin, m, 0xfff3dc, 1.0);
        continue;
      }

      if (/(drl|daytime)/.test(mn)) {
        recordLightMat(rig.lightMats.drl, m, 0xf2f8ff, 1.4);
        if ((mc.z - carCenter.z) * f > carSize.z * 0.25) frontHeadlampPositions.push(mc.clone());
        continue;
      }

      if (
        /(taillight|taillamp|tail_?light|tail_?lamp|tail_?bar|tail_?lens|tail_?led|tail_?brake|tail_?pod|tail_?ruby|r_tailight|red_glass|lensred|chmsl|brakelight|r_glass)/.test(
          mn,
        )
      ) {
        recordLightMat(rig.lightMats.tail, m, 0xff111e, 1.2);
        continue;
      }

      if (
        /(headlight|headlamp|headproj|headled|fog|whiteglow|light_emiss|ext_light|light_1|light_2|emiss_flare|light_lens|lamp_inner)/.test(
          mn,
        ) ||
        (mn.includes('glow') && (mc.z - carCenter.z) * f > 0)
      ) {
        recordLightMat(rig.lightMats.head, m, 0xf4f8ff, 1.5);
        if ((mc.z - carCenter.z) * f > carSize.z * 0.25 && !mn.includes('fog')) {
          frontHeadlampPositions.push(mc.clone());
        }
        continue;
      }

      if (m.emissive && m.emissive.r + m.emissive.g + m.emissive.b > 0.25) {
        const isFront = (mc.z - carCenter.z) * f > 0.15;
        if (isFront) {
          recordLightMat(rig.lightMats.head, m, 0xf4f8ff, 1.2);
          frontHeadlampPositions.push(mc.clone());
        } else if ((mc.z - carCenter.z) * f < -0.15) {
          recordLightMat(rig.lightMats.tail, m, 0xff111e, 1.2);
        } else {
          recordLightMat(rig.lightMats.cabin, m, 0xfff3dc, 1.0);
        }
      }
    }
  });

  let detectedHeadY = carBox.min.y + carSize.y * 0.51;
  if (frontHeadlampPositions.length > 0) {
    const avgY =
      frontHeadlampPositions.reduce((s, v) => s + v.y, 0) / frontHeadlampPositions.length;
    detectedHeadY = THREE.MathUtils.clamp(
      avgY,
      carBox.min.y + carSize.y * 0.42,
      carBox.min.y + carSize.y * 0.62,
    );
  }

  rig.dynamicLights = createAutomotiveBeamRig(
    bodyRoot,
    carBox,
    carCenter,
    carSize,
    frontDirZ,
    detectedHeadY,
  );

  bodyRoot.updateMatrixWorld(true);
  root.updateMatrixWorld(true);
  return rig;
}

// ============================================================================
// 5. REALISTIC AUTOMOTIVE SPOTLIGHTS & SOFT FRESNEL VOLUMETRIC BEAMS
// ============================================================================
function createAutomotiveBeamRig(
  parent: THREE.Object3D,
  box: THREE.Box3,
  center: THREE.Vector3,
  size: THREE.Vector3,
  f: number,
  headY: number,
): RigDynamicLights {
  const g = createWorldPivot(parent, 'Rig_DynamicLights', new THREE.Vector3(0, 0, 0));

  const frontZ = center.z + f * size.z * 0.47;
  const rearZ = center.z - f * size.z * 0.49;
  const lampX = size.x * 0.34;
  const tailY = box.min.y + size.y * 0.54;

  const makeHeadSpot = (sideX: number) => {
    const spot = new THREE.SpotLight(0xf2f7ff, 0, 15, Math.PI * 0.24, 0.78, 1.6);
    spot.position.set(sideX, headY, frontZ + f * 0.08);
    spot.target.position.set(sideX * 1.1, 0.02, frontZ + f * 7.2);
    g.add(spot);
    g.add(spot.target);
    return spot;
  };
  const spotL = makeHeadSpot(lampX);
  const spotR = makeHeadSpot(-lampX);

  const coneGeo = new THREE.ConeGeometry(1.15, 5.4, 32, 1, true);
  coneGeo.translate(0, -2.7, 0);
  coneGeo.rotateX(f > 0 ? -Math.PI / 2 + 0.085 : Math.PI / 2 - 0.085);

  const beamMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xdceeff) },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float edge = pow(abs(dot(normalize(vNormalView), viewDir)), 2.2);
        float lenFade = smoothstep(0.0, 0.78, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
        float alpha = edge * lenFade * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const beamL = new THREE.Mesh(coneGeo, beamMat);
  beamL.position.set(lampX, headY, frontZ + f * 0.04);
  beamL.visible = false;
  const beamR = new THREE.Mesh(coneGeo, beamMat);
  beamR.position.set(-lampX, headY, frontZ + f * 0.04);
  beamR.visible = false;
  g.add(beamL, beamR);

  const tailL = new THREE.PointLight(0xff1424, 0, 3.8, 2);
  tailL.position.set(lampX, tailY - 0.14, rearZ - f * 0.28);
  const tailR = new THREE.PointLight(0xff1424, 0, 3.8, 2);
  tailR.position.set(-lampX, tailY - 0.14, rearZ - f * 0.28);
  g.add(tailL, tailR);

  const turnL = new THREE.PointLight(0xff9200, 0, 3.4, 2);
  turnL.position.set(size.x * 0.68, headY - 0.16, center.z + f * size.z * 0.36);
  const turnR = new THREE.PointLight(0xff9200, 0, 3.4, 2);
  turnR.position.set(-size.x * 0.68, headY - 0.16, center.z + f * size.z * 0.36);
  g.add(turnL, turnR);

  return {
    group: g,
    spotL,
    spotR,
    beamL,
    beamR,
    beamMat,
    tailL,
    tailR,
    turnL,
    turnR,
    dispose() {
      coneGeo.dispose();
      beamMat.dispose();
    },
  };
}

// ============================================================================
// 6. SYNTHESIZED AUTOMOTIVE WEB AUDIO ENGINE (Opt-in, Zero External Files!)
// ============================================================================
export class CarSoundSynth {
  private enabled = false;
  private ctx: AudioContext | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private ensureContext(): boolean {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return true;
    }
    const win = window as Window & { webkitAudioContext?: typeof AudioContext };
    const AC = window.AudioContext || win.webkitAudioContext;
    if (!AC) return false;

    try {
      this.ctx = new AC();
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 160;

      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc1.frequency.value = 46;

      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'triangle';
      this.engineOsc2.frequency.value = 92;

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc1.start();
      this.engineOsc2.start();
      return true;
    } catch {
      return false;
    }
  }

  setEnabled(on: boolean) {
    this.enabled = Boolean(on);
    if (this.enabled) {
      this.ensureContext();
    } else if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  updateEngine(speedKmh: number) {
    if (!this.enabled || !this.ctx || !this.engineGain || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter) {
      return;
    }
    const spd = Math.abs(speedKmh);
    const now = this.ctx.currentTime;
    if (spd < 0.5) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.14);
      return;
    }
    const t = Math.min(1, spd / 120);
    const baseHz = 44 + t * 82;
    this.engineOsc1.frequency.setTargetAtTime(baseHz, now, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(baseHz * 2.01, now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(140 + t * 320, now, 0.1);
    this.engineGain.gain.setTargetAtTime(0.025 + t * 0.04, now, 0.1);
  }

  playLatch(opening = true) {
    if (!this.enabled || !this.ensureContext() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(opening ? 190 : 120, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 75 : 48, now + 0.09);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playRelayTick(high = true) {
    if (!this.enabled || !this.ensureContext() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(high ? 1320 : 940, now);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  playWelcomeChime() {
    if (!this.enabled || !this.ensureContext() || !this.ctx) return;
    const now = this.ctx.currentTime;
    [880, 1174.66].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.14;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.07, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.16);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.18);
    });
  }

  dispose() {
    this.enabled = false;
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
    } catch {
      // Ignore already stopped oscillators
    }
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.engineFilter = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
