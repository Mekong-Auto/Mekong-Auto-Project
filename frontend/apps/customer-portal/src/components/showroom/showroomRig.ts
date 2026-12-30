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

// Zero-allocation scratch vectors for fast AABB triangle reject/accept & raw wheel splitting
const _srP0 = new THREE.Vector3();
const _srP1 = new THREE.Vector3();
const _srP2 = new THREE.Vector3();
const _srN0 = new THREE.Vector3();
const _srN1 = new THREE.Vector3();
const _srN2 = new THREE.Vector3();
const _srV0: ClipVertex = { p: _srP0, n: _srN0, uv: new THREE.Vector2() };
const _srV1: ClipVertex = { p: _srP1, n: _srN1, uv: new THREE.Vector2() };
const _srV2: ClipVertex = { p: _srP2, n: _srN2, uv: new THREE.Vector2() };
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
  if (triCount < 1) return new Map();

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

  const buckets = new Map<ShowroomPanelKey, { pos: number[]; nrm: number[]; uv: number[] }>();
  for (const r of activeRegions) buckets.set(r.key, { pos: [], nrm: [], uv: [] });
  const remPos: number[] = [];
  const remNrm: number[] = [];
  const remUv: number[] = [];
  const clipScratch: ClipVertex[] = [];
  const nrmAttr = geo.attributes.normal;

  const boxContainsPt = (box: THREE.Box3, pt: THREE.Vector3) =>
    pt.x >= box.min.x &&
    pt.x <= box.max.x &&
    pt.y >= box.min.y &&
    pt.y <= box.max.y &&
    pt.z >= box.min.z &&
    pt.z <= box.max.z;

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

      // Zero-allocation fast-accept for ~99% of triangles strictly inside a single clip box!
      let fastHandled = false;
      for (const r of activeRegions) {
        if (r.box && boxContainsPt(r.box, _srP0) && boxContainsPt(r.box, _srP1) && boxContainsPt(r.box, _srP2)) {
          let pass = true;
          if (r.testTri) {
            if (nrmAttr) {
              _srN0.set(nrmAttr.getX(i0), nrmAttr.getY(i0), nrmAttr.getZ(i0)).applyMatrix3(normMat).normalize();
              _srN1.set(nrmAttr.getX(i1), nrmAttr.getY(i1), nrmAttr.getZ(i1)).applyMatrix3(normMat).normalize();
              _srN2.set(nrmAttr.getX(i2), nrmAttr.getY(i2), nrmAttr.getZ(i2)).applyMatrix3(normMat).normalize();
            } else {
              _srN0.set(0, 1, 0);
              _srN1.set(0, 1, 0);
              _srN2.set(0, 1, 0);
            }
            pass = r.testTri(_srV0, _srV1, _srV2);
          }
          if (pass) {
            const bkt = buckets.get(r.key);
            if (bkt) pushRawTriFromGeo(geo, i0, i1, i2, bkt.pos, bkt.nrm, bkt.uv);
          } else {
            pushRawTriFromGeo(geo, i0, i1, i2, remPos, remNrm, remUv);
          }
          fastHandled = true;
          break;
        }
      }
      if (fastHandled) continue;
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
          if (targetBucket) {
            clipScratch.length = 0;
            pushPolyAsTris(curIn, clipScratch);
            pushWorldVertsToRaw(
              clipScratch,
              invWorld,
              invNormMat,
              targetBucket.pos,
              targetBucket.nrm,
              targetBucket.uv,
            );
          }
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
      clipScratch.length = 0;
      for (const poly of remPolys) pushPolyAsTris(poly, clipScratch);
      pushWorldVertsToRaw(clipScratch, invWorld, invNormMat, remPos, remNrm, remUv);
    }
  }

  let anyExtracted = false;
  for (const bkt of buckets.values()) {
    if (bkt.pos.length >= 9) {
      anyExtracted = true;
      break;
    }
  }
  if (!anyExtracted) return new Map();

  const created = new Map<ShowroomPanelKey, THREE.Mesh>();
  const parent = mesh.parent;
  if (!parent) return created;

  for (const [key, bkt] of buckets.entries()) {
    if (bkt.pos.length < 9) {
      for (let i = 0; i < bkt.pos.length; i++) remPos.push(bkt.pos[i]);
      for (let i = 0; i < bkt.nrm.length; i++) remNrm.push(bkt.nrm[i]);
      for (let i = 0; i < bkt.uv.length; i++) remUv.push(bkt.uv[i]);
      continue;
    }
    const subGeo = buildGeometryFromRawArrays(bkt.pos, bkt.nrm, bkt.uv);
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
// 2. EXACT QUADRANT & CYLINDRICAL WHEEL SPLITTERS (Zero-Cut Wheel Separation!)
// ============================================================================
type WheelQuadKey = 'FL' | 'FR' | 'RL' | 'RR';

interface WheelCylinderBound {
  cy: number;
  cz: number;
  rMax: number;
  xMinAbs: number;
  xMaxAbs: number;
}

type WheelCylinderMap = Partial<Record<WheelQuadKey, WheelCylinderBound>>;

/** Strictly matches standalone word "rim" / "rims" without EVER matching "trim" or "pocketrim". */
function hasRimToken(text: string): boolean {
  return /(?:^|[\s_.-])rims?(?:$|[\s_.-]|\d)/.test(text);
}

/**
 * Surgically extracts ONLY triangles inside the 4 exact wheel cylinders from a mixed mesh
 * (e.g., Vios alloys/tires welded with exterior trim, Innova rims welded with exhaust pipe,
 * Veloz wheel pockets welded with rear tailgate garnish), leaving all non-wheel body/trim
 * geometry untouched on the original mesh.
 */
function extractWheelCylindersFromMesh(
  mesh: THREE.Mesh,
  carCenter: THREE.Vector3,
  frontDirZ: number,
  cylinders: WheelCylinderMap,
): Partial<Record<WheelQuadKey, THREE.Mesh>> | null {
  const geo = mesh.geometry;
  if (!geo || !geo.attributes?.position || !mesh.parent) return null;

  mesh.updateWorldMatrix(true, false);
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
  const stay = { pos: [] as number[], nrm: [] as number[], uv: [] as number[] };

  let extractedTris = 0;
  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

    const x0 = posAttr.getX(i0), y0 = posAttr.getY(i0), z0 = posAttr.getZ(i0);
    const x1 = posAttr.getX(i1), y1 = posAttr.getY(i1), z1 = posAttr.getZ(i1);
    const x2 = posAttr.getX(i2), y2 = posAttr.getY(i2), z2 = posAttr.getZ(i2);
    const wx = (m[0] * (x0 + x1 + x2) + m[4] * (y0 + y1 + y2) + m[8] * (z0 + z1 + z2)) / 3 + m[12];
    const wy = (m[1] * (x0 + x1 + x2) + m[5] * (y0 + y1 + y2) + m[9] * (z0 + z1 + z2)) / 3 + m[13];
    const wz = (m[2] * (x0 + x1 + x2) + m[6] * (y0 + y1 + y2) + m[10] * (z0 + z1 + z2)) / 3 + m[14];

    const isLeft = wx >= carCenter.x;
    const isFront = (wz - carCenter.z) * frontDirZ >= 0;
    const qKey = `${isFront ? 'F' : 'R'}${isLeft ? 'L' : 'R'}` as WheelQuadKey;
    const cyl = cylinders[qKey];
    const absX = Math.abs(wx - carCenter.x);

    if (
      cyl &&
      absX >= cyl.xMinAbs &&
      absX <= cyl.xMaxAbs &&
      Math.hypot(wy - cyl.cy, wz - cyl.cz) <= cyl.rMax
    ) {
      extractedTris++;
      const q = quads[qKey];
      pushRawTriFromGeo(geo, i0, i1, i2, q.pos, q.nrm, q.uv);
    } else {
      pushRawTriFromGeo(geo, i0, i1, i2, stay.pos, stay.nrm, stay.uv);
    }
  }

  if (extractedTris === 0) return null;

  const created: Partial<Record<WheelQuadKey, THREE.Mesh>> = {};
  const parent = mesh.parent;
  for (const qKey of ['FL', 'FR', 'RL', 'RR'] as const) {
    const arr = quads[qKey];
    if (arr.pos.length < 9) continue;
    const subGeo = buildGeometryFromRawArrays(arr.pos, arr.nrm, arr.uv);
    if (!subGeo) continue;
    const subMesh = new THREE.Mesh(subGeo, mesh.material);
    subMesh.name = `${mesh.name}_Wheel_${qKey}`;
    subMesh.position.copy(mesh.position);
    subMesh.quaternion.copy(mesh.quaternion);
    subMesh.scale.copy(mesh.scale);
    subMesh.castShadow = mesh.castShadow;
    subMesh.receiveShadow = mesh.receiveShadow;
    subMesh.userData._isWheelMesh = true;
    parent.add(subMesh);
    created[qKey] = subMesh;
  }

  if (Object.keys(created).length === 0) return null;

  const stayGeo = buildGeometryFromRawArrays(stay.pos, stay.nrm, stay.uv);
  if (stayGeo) {
    mesh.geometry.dispose();
    mesh.geometry = stayGeo;
  } else {
    mesh.visible = false;
    mesh.userData._fullyReplaced = true;
    mesh.geometry.dispose();
    mesh.geometry = new THREE.BufferGeometry();
  }
  return created;
}

/**
 * Computes the true hinge X of a door strictly from vertices along its front hinge seam,
 * so protruding side mirrors never push the hinge pivot outboard into mid-air.
 */
function computeDoorHingeX(
  meshes: THREE.Mesh[],
  isLeft: boolean,
  box: THREE.Box3,
  frontDirZ: number,
): number {
  const frontEdgeZ = frontDirZ > 0 ? box.max.z : box.min.z;
  // Side mirrors always sit above beltline (>62% of door height); real door hinges sit below!
  const beltlineY = box.min.y + (box.max.y - box.min.y) * 0.58;
  let edgeOuterX = isLeft ? -Infinity : Infinity;
  let found = false;
  const v = new THREE.Vector3();

  for (const m of meshes) {
    const posAttr = m.geometry?.attributes?.position;
    if (!posAttr) continue;
    m.updateWorldMatrix(true, false);
    const mw = m.matrixWorld;
    const step = Math.max(1, Math.floor(posAttr.count / 4000));
    for (let i = 0; i < posAttr.count; i += step) {
      v.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(mw);
      if (v.y > beltlineY) continue;
      const nearFront = frontDirZ > 0 ? v.z >= frontEdgeZ - 0.18 : v.z <= frontEdgeZ + 0.18;
      if (!nearFront) continue;
      if (isLeft) {
        if (v.x > edgeOuterX) {
          edgeOuterX = v.x;
          found = true;
        }
      } else {
        if (v.x < edgeOuterX) {
          edgeOuterX = v.x;
          found = true;
        }
      }
    }
  }

  if (found) {
    return isLeft ? edgeOuterX - 0.035 : edgeOuterX + 0.035;
  }
  return isLeft ? box.max.x - 0.06 : box.min.x + 0.06;
}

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

    // 1. Steering wheel detection across ALL 8 Toyota models (including Corolla Cross & Innova Cross!)
    const isCorollaCrossWheel =
      carId === 'corolla_cross_2026' &&
      (ln === 'sm_int_leather_l' ||
        ln === 'sm_int_dash_l_12' ||
        ln === 'sm_int_dash_l_07' ||
        ln.startsWith('cc26_sw_'));
    const isInnovaWheel =
      carId === 'innova_zenix_2023' &&
      (ln === 'object_48' || ln === 'object_64' || ln === 'object_47');
    const isAltisPaddle =
      carId === 'altis_2018' && (ln === 'altis_v3_paddle_l' || ln === 'altis_v3_paddle_r');

    if (
      isCorollaCrossWheel ||
      isInnovaWheel ||
      isAltisPaddle ||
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
      if (
        ln.startsWith('moon_door') ||
        ln === 'glass_d_glass_0' ||
        ln === 'glass_carp_plastic_0'
      ) {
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

  const halfX = carSize.x * 0.5;
  const halfZ = carSize.z * 0.5;
  const minY = carBox.min.y;
  const H = carSize.y;
  const f = frontDirZ;

  // C. RIG ALL 4 WHEELS FIRST (BEFORE panel clipping so mixed wheel/trim meshes are cleanly separated!)
  const wheelGroups: Record<WheelQuadKey, { spin: THREE.Mesh[]; caliper: THREE.Mesh[] }> = {
    FL: { spin: [], caliper: [] },
    FR: { spin: [], caliper: [] },
    RL: { spin: [], caliper: [] },
    RR: { spin: [], caliper: [] },
  };

  const addWheelSplit = (
    split: Partial<Record<WheelQuadKey, THREE.Mesh>> | null,
    role: 'spin' | 'caliper',
  ) => {
    if (!split) return;
    for (const [qKey, subM] of Object.entries(split) as Array<[WheelQuadKey, THREE.Mesh]>) {
      subM.userData._isWheelMesh = true;
      wheelGroups[qKey][role].push(subM);
    }
  };

  const measureQuadCylinders = (
    rAdjust: number,
    xMinAbs: number,
    xMaxAbs: number,
    onlyQuads?: WheelQuadKey[],
  ): WheelCylinderMap => {
    const map: WheelCylinderMap = {};
    for (const qKey of onlyQuads ?? (['FL', 'FR', 'RL', 'RR'] as const)) {
      const meshes = wheelGroups[qKey].spin;
      if (meshes.length === 0) continue;
      const b = new THREE.Box3();
      for (const m of meshes) b.expandByObject(m);
      const c = b.getCenter(new THREE.Vector3());
      const s = b.getSize(new THREE.Vector3());
      const r = Math.max(0.24, Math.min(0.45, Math.max(s.y, s.z) * 0.5)) + rAdjust;
      map[qKey] = { cy: c.y, cz: c.z, rMax: r, xMinAbs, xMaxAbs };
    }
    return map;
  };

  if (carId === 'vios_2018') {
    // Vios GLB welds wheels together with exterior trims/chrome/brake discs:
    // extract ONLY the 4 tight wheel cylinders so body/interior/trim meshes stay untouched!
    const viosCyl = (rMax: number, xMinAbs: number, xMaxAbs: number, quads: WheelQuadKey[]): WheelCylinderMap => {
      const out: WheelCylinderMap = {};
      for (const q of quads) {
        const isF = q.startsWith('F');
        out[q] = {
          cy: minY + 0.298,
          cz: carCenter.z + (isF ? f * 1.315 : -f * 1.245),
          rMax,
          xMinAbs,
          xMaxAbs,
        };
      }
      return out;
    };

    for (const m of allMeshes) {
      const ln = (m.name || '').toLowerCase();
      if (ln === 'ext_blacktrim_3') {
        addWheelSplit(
          extractWheelCylindersFromMesh(m, carCenter, f, viosCyl(0.315, 0.6, 0.88, ['FL', 'FR'])),
          'spin',
        );
      } else if (ln === 'ext_blacktrim_0') {
        // Rear tires are welded inside Ext_BlackTrim_0; extract ONLY RL/RR cylinders
        addWheelSplit(
          extractWheelCylindersFromMesh(m, carCenter, f, viosCyl(0.315, 0.61, 0.88, ['RL', 'RR'])),
          'spin',
        );
      } else if (ln === 'ext_alloyschrome_0') {
        addWheelSplit(
          extractWheelCylindersFromMesh(
            m,
            carCenter,
            f,
            viosCyl(0.235, 0.76, 0.88, ['FL', 'FR', 'RL', 'RR']),
          ),
          'spin',
        );
      } else if (ln === 'ext_brakediscs') {
        addWheelSplit(
          extractWheelCylindersFromMesh(
            m,
            carCenter,
            f,
            viosCyl(0.235, 0.62, 0.86, ['FL', 'FR', 'RL', 'RR']),
          ),
          'spin',
        );
      } else if (ln === 'ext_lampchrome') {
        addWheelSplit(
          extractWheelCylindersFromMesh(
            m,
            carCenter,
            f,
            viosCyl(0.225, 0.8, 0.86, ['FL', 'FR', 'RL', 'RR']),
          ),
          'spin',
        );
      } else if (ln === 'ext_rearvents') {
        // Misnamed front brake calipers sitting right on top of front brake discs
        addWheelSplit(splitMultiWheelMesh(m, carCenter, f), 'caliper');
      }
    }
  } else if (carId === 'innova_zenix_2023') {
    // Pass 1: Pure 4-tire meshes (Object_71, Object_72, Object_73)
    for (const m of allMeshes) {
      const ln = (m.name || '').toLowerCase();
      if (ln === 'object_71' || ln === 'object_72' || ln === 'object_73') {
        addWheelSplit(splitMultiWheelMesh(m, carCenter, f), 'spin');
      }
    }
    // Pass 2: Extract alloy rims (Object_22, leaving exhaust pipe), sidewall rings (Object_23),
    // and Toyota center hub logos (Object_24) strictly inside the measured 4 wheel cylinders!
    const rimCyl = measureQuadCylinders(-0.04, 0.64, 0.92);
    const sideCyl = measureQuadCylinders(0.015, 0.83, 0.9);
    const hubCyl: WheelCylinderMap = {};
    for (const q of ['FL', 'FR', 'RL', 'RR'] as const) {
      const base = rimCyl[q];
      if (base) hubCyl[q] = { ...base, rMax: 0.11, xMinAbs: 0.81, xMaxAbs: 0.9 };
    }
    for (const m of allMeshes) {
      const ln = (m.name || '').toLowerCase();
      if (ln === 'object_22') {
        addWheelSplit(extractWheelCylindersFromMesh(m, carCenter, f, rimCyl), 'spin');
      } else if (ln === 'object_23') {
        addWheelSplit(extractWheelCylindersFromMesh(m, carCenter, f, sideCyl), 'spin');
      } else if (ln === 'object_24') {
        addWheelSplit(extractWheelCylindersFromMesh(m, carCenter, f, hubCyl), 'spin');
      }
    }
  } else if (carId === 'veloz_2022') {
    // Pass 1: Pure 4-wheel meshes (tires, spokes, hub rings, hardware, brake rotors, red calipers)
    for (const m of allMeshes) {
      const ln = (m.name || '').toLowerCase();
      if (
        ln === 'veloz_tires_4x' ||
        ln === 'veloz_wheelspokes_17in' ||
        ln === 'veloz_wheelhubrings' ||
        ln === 'veloz_wheelhardware' ||
        ln === 'veloz_brakerotors_4x'
      ) {
        addWheelSplit(splitMultiWheelMesh(m, carCenter, f), 'spin');
      } else if (
        ln.startsWith('veloz_brakecaliper_') ||
        ln.startsWith('veloz_brakecaliperclip_')
      ) {
        const wb = new THREE.Box3().setFromObject(m);
        const wc = wb.getCenter(new THREE.Vector3());
        const qKey = `${(wc.z - carCenter.z) * f >= 0 ? 'F' : 'R'}${wc.x >= carCenter.x ? 'L' : 'R'}` as WheelQuadKey;
        m.userData._isWheelMesh = true;
        wheelGroups[qKey].caliper.push(m);
      }
    }
    // Pass 2: Extract wheel pockets ONLY (leaving the 513 rear tailgate garnish verts on the tailgate!)
    // and silver caliper housings ONLY (leaving stray bumper verts on the body!)
    const pocketCyl = measureQuadCylinders(-0.04, 0.64, 0.93);
    const calSilverCyl = measureQuadCylinders(0.06, 0.74, 0.93);
    for (const m of allMeshes) {
      const ln = (m.name || '').toLowerCase();
      if (ln === 'veloz_wheelpockets_twotone') {
        addWheelSplit(extractWheelCylindersFromMesh(m, carCenter, f, pocketCyl), 'spin');
      } else if (ln === 'veloz_cladding_roofrails_trim_3') {
        addWheelSplit(extractWheelCylindersFromMesh(m, carCenter, f, calSilverCyl), 'caliper');
      }
    }
  } else {
    // Camry, Corolla Cross, Fortuner, Hilux, Corolla Altis — clean strict wheel detection
    // (NEVER matches "trim", wheel arch liners, shifters, emblems, mirrors, or body panels!)
    const wheelCandidates: Array<{ mesh: THREE.Mesh; role: 'spin' | 'caliper' }> = [];
    for (const o of allMeshes) {
      if (o.userData._fullyReplaced) continue;
      const ln = (o.name || '').toLowerCase();
      const anc = getAncestorNames(o);
      const mats = (Array.isArray(o.material) ? o.material : [o.material]).filter(Boolean);
      const matNames = mats.map((m) => (m.name || '').toLowerCase()).join(' ');
      const mStr = `${ln} ${anc} ${matNames}`;

      if (
        ln.startsWith('mech_') ||
        ln.includes('pedal') ||
        ln.includes('steering') ||
        ln.includes('sw_') ||
        anc.includes('steeringwheel') ||
        anc.includes('steering_wheel')
      ) {
        continue;
      }

      // Hard exclusions so trims, arches, interior/exterior accents NEVER enter wheels
      if (
        ln.includes('door') ||
        ln.includes('boot') ||
        ln.includes('body') ||
        ln.includes('carbody') ||
        ln.includes('light') ||
        ln.includes('badge') ||
        ln.includes('arch') ||
        ln.includes('liner') ||
        ln.includes('shifter') ||
        ln.includes('plate') ||
        ln.includes('emblem') ||
        ln.includes('mirror') ||
        ln.includes('headliner') ||
        ln.includes('seat') ||
        ln.includes('skid') ||
        ln.includes('tow') ||
        ln.includes('antenna') ||
        ln.includes('washer') ||
        ln.includes('console') ||
        ln.includes('cluster') ||
        ln.includes('cladding')
      ) {
        continue;
      }

      // Per-model additions for previously missed pure wheel parts
      if (
        carId === 'altis_2018' &&
        (ln === 'circle.003_chrome_2_0' || ln === 'circle.006_calliper_2_0')
      ) {
        // Circle.003 = 4 wheel center cap Toyota logos; calliper_2 = 4 concentric brake rotor discs
        wheelCandidates.push({ mesh: o, role: 'spin' });
        continue;
      }
      if (
        carId === 'camry_2025' &&
        (ln === 'polysurface5735_black_0' ||
          ln === 'polysurface5968_black_0' ||
          ln === 'polysurface6103_black_0')
      ) {
        // Inner black wheel drum backing plates
        wheelCandidates.push({ mesh: o, role: 'caliper' });
        continue;
      }

      // On Hilux, BRAKE_FL_0/FR_0 (mat=TRIM_BlackPlastic) welds the brake dust shield with a
      // 1.5m underbody bracket running back to z=0.24; extract ONLY the hub dust shield onto steerPivot!
      if (carId === 'hilux_2026' && (ln === 'brake_fl_0' || ln === 'brake_fr_0')) {
        const hiluxFrontHub: WheelCylinderMap = {
          FL: { cy: minY + 0.39, cz: carCenter.z + f * 1.79, rMax: 0.24, xMinAbs: 0.62, xMaxAbs: 0.92 },
          FR: { cy: minY + 0.39, cz: carCenter.z + f * 1.79, rMax: 0.24, xMinAbs: 0.62, xMaxAbs: 0.92 },
        };
        addWheelSplit(extractWheelCylindersFromMesh(o, carCenter, f, hiluxFrontHub), 'caliper');
        continue;
      }

      const isWheelLike =
        mStr.includes('wheel') ||
        mStr.includes('tire') ||
        mStr.includes('tyre') ||
        hasRimToken(ln) ||
        hasRimToken(matNames) ||
        mStr.includes('caliper') ||
        mStr.includes('calliper') ||
        mStr.includes('rotor') ||
        mStr.includes('brake_disc') ||
        mStr.includes('brakedisc') ||
        /\bbrake_(fl|fr|rl|rr|front|rear)\b/.test(ln) ||
        /\bbrake_(fl|fr|rl|rr|front|rear)\b/.test(anc) ||
        /\bbrakes\b/.test(mStr);

      if (!isWheelLike) continue;

      // Determine caliper (non-spinning, steers with front knuckle) vs spinning tire/rim/rotor
      const isCaliper =
        mStr.includes('caliper') ||
        mStr.includes('calliper') ||
        (carId === 'hilux_2026' &&
          (matNames.includes('brake_caliper') || matNames.includes('trim_blackplastic')));
      wheelCandidates.push({ mesh: o, role: isCaliper ? 'caliper' : 'spin' });
    }

    for (const { mesh: wm, role } of wheelCandidates) {
      const split = splitMultiWheelMesh(wm, carCenter, f);
      if (split) {
        addWheelSplit(split, role);
      } else {
        const wb = new THREE.Box3().setFromObject(wm);
        const wc = wb.getCenter(new THREE.Vector3());
        if (wc.y > minY + H * 0.48) continue;
        const isLeft = wc.x >= carCenter.x;
        const isFront = (wc.z - carCenter.z) * f >= 0;
        const qKey = `${isFront ? 'F' : 'R'}${isLeft ? 'L' : 'R'}` as WheelQuadKey;
        wm.userData._isWheelMesh = true;
        wheelGroups[qKey][role].push(wm);
      }
    }
  }

  const allWheelMeshes = new Set<THREE.Mesh>();
  for (const qKey of ['FL', 'FR', 'RL', 'RR'] as const) {
    const g = wheelGroups[qKey];
    if (g.spin.length === 0) continue;

    // Compute exact concentric wheel center from the circular tire/outer-rim meshes (size.y >= 0.42)
    // so small hub bolts or valve stems never shift the rotation axis off-center!
    const fullBox = new THREE.Box3();
    const tireBox = new THREE.Box3();
    for (const m of g.spin) {
      const mb = new THREE.Box3().setFromObject(m);
      fullBox.union(mb);
      const ms = mb.getSize(new THREE.Vector3());
      if (ms.y >= 0.42 && ms.z >= 0.42) {
        tireBox.union(mb);
      }
    }
    const refBox = tireBox.isEmpty() ? fullBox : tireBox;
    const wc = refBox.getCenter(new THREE.Vector3());
    const ws = refBox.getSize(new THREE.Vector3());
    const radius = Math.max(0.24, Math.min(0.48, ws.y * 0.5));

    const steerPivot = createWorldPivot(root, `Rig_WheelSteer_${qKey}`, wc);
    const spinPivot = new THREE.Group();
    spinPivot.name = `Rig_WheelSpin_${qKey}`;
    steerPivot.add(spinPivot);
    steerPivot.updateMatrixWorld(true);

    attachMeshesToPivot(steerPivot, g.caliper);
    attachMeshesToPivot(spinPivot, g.spin);

    g.spin.forEach((m) => {
      m.userData._isWheelMesh = true;
      allWheelMeshes.add(m);
    });
    g.caliper.forEach((m) => {
      m.userData._isWheelMesh = true;
      allWheelMeshes.add(m);
    });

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

  // D. Exact Sutherland-Hodgman clipping for welded hood / trunk / side doors
  //    Calibrated per-model from actual GLB geometry so doors, mirrors, trims, badges,
  //    and interior door panels move as ONE solid unit with zero floating scraps!
  const clipRegions: ClipRegion[] = [];

  if (nativeBuckets.hood.length === 0) {
    const hoodSpecs: Record<string, { w: number; yMin: number; yMax: number; zNear: number; zFar: number }> = {
      camry_2025: { w: 0.63, yMin: minY + 0.82, yMax: minY + 1.12, zNear: 1.02, zFar: 2.12 },
      fortuner_2025: { w: 0.64, yMin: minY + 1.05, yMax: minY + 1.42, zNear: 0.96, zFar: 2.08 },
      corolla_cross_2026: { w: 0.63, yMin: minY + 0.92, yMax: minY + 1.2, zNear: 0.88, zFar: 1.98 },
      hilux_2026: { w: 0.63, yMin: minY + 1.14, yMax: minY + 1.46, zNear: 1.45, zFar: 2.46 },
      innova_zenix_2023: { w: 0.64, yMin: minY + 1.02, yMax: minY + 1.32, zNear: 1.0, zFar: 2.12 },
      veloz_2022: { w: 0.63, yMin: minY + 0.95, yMax: minY + 1.25, zNear: 1.0, zFar: 2.06 },
      altis_2018: { w: 0.62, yMin: minY + 0.78, yMax: minY + 1.08, zNear: 0.9, zFar: 1.98 },
      vios_2018: { w: 0.62, yMin: minY + 0.76, yMax: minY + 1.06, zNear: 0.89, zFar: 1.96 },
    };
    const hs = hoodSpecs[carId];
    const hoodW = hs
      ? hs.w
      : engBox.isEmpty()
        ? halfX * 0.62
        : Math.min(halfX * 0.64, (engBox.max.x - engBox.min.x) * 0.54);
    const hoodYMin = hs
      ? hs.yMin
      : engBox.isEmpty()
        ? minY + H * 0.46
        : Math.max(minY + H * 0.45, engBox.max.y - 0.05);
    const hoodYMax = hs ? hs.yMax : minY + H * 0.8;
    const zNear = carCenter.z + f * (hs ? hs.zNear : halfZ * 0.45);
    const zFar = carCenter.z + f * (hs ? hs.zFar : halfZ * 0.88);
    const hBox = new THREE.Box3(
      new THREE.Vector3(carCenter.x - hoodW, hoodYMin, Math.min(zNear, zFar)),
      new THREE.Vector3(carCenter.x + hoodW, hoodYMax, Math.max(zNear, zFar)),
    );
    clipRegions.push({
      key: 'hood',
      box: hBox,
      planes: makeBoxPlanes(hBox),
      testTri: (v0, v1, v2) => (v0.n.y + v1.n.y + v2.n.y) / 3 > 0.28,
    });
  }

  if (carId === 'hilux_2026') {
    // Tight pickup tailgate box aligned exactly with BODY_TailgatePanel (avoids side taillights & bumper!)
    const tW = 0.785;
    const tYMin = minY + 0.55;
    const tYMax = minY + 1.33;
    const zNear = carCenter.z - f * 2.49;
    const zFar = carCenter.z - f * 2.66;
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
    const trunkSpecs: Record<
      string,
      { w: number; yMin: number; yMax: number; zNear: number; zFar: number; solid: boolean }
    > = {
      corolla_cross_2026: { w: 0.65, yMin: minY + 0.54, yMax: minY + 1.49, zNear: 1.66, zFar: 2.25, solid: true },
      innova_zenix_2023: { w: 0.68, yMin: minY + 0.55, yMax: minY + 1.64, zNear: 1.76, zFar: 2.4, solid: true },
      veloz_2022: { w: 0.66, yMin: minY + 0.52, yMax: minY + 1.61, zNear: 1.76, zFar: 2.3, solid: true },
      altis_2018: { w: 0.62, yMin: minY + 0.68, yMax: minY + 1.12, zNear: 1.62, zFar: 2.33, solid: false },
      vios_2018: { w: 0.62, yMin: minY + 0.68, yMax: minY + 1.14, zNear: 1.54, zFar: 2.24, solid: false },
    };
    const ts = trunkSpecs[carId];
    const isHatch =
      carId === 'veloz_2022' ||
      carId === 'corolla_cross_2026' ||
      carId === 'innova_zenix_2023';
    const tW = ts ? ts.w : halfX * 0.64;
    const tYMin = ts ? ts.yMin : minY + H * (isHatch ? 0.34 : 0.48);
    const tYMax = ts ? ts.yMax : minY + H * (isHatch ? 0.92 : 0.76);
    const zNear = carCenter.z - f * (ts ? ts.zNear : halfZ * (isHatch ? 0.74 : 0.66));
    const zFar = carCenter.z - f * (ts ? ts.zFar : halfZ * 0.99);
    const tBox = new THREE.Box3(
      new THREE.Vector3(carCenter.x - tW, tYMin, Math.min(zNear, zFar)),
      new THREE.Vector3(carCenter.x + tW, tYMax, Math.max(zNear, zFar)),
    );
    clipRegions.push({
      key: 'trunk',
      box: tBox,
      planes: makeBoxPlanes(tBox),
      testTri: (v0, v1, v2) => {
        if (ts?.solid) return true;
        const ny = (v0.n.y + v1.n.y + v2.n.y) / 3;
        const nz = ((v0.n.z + v1.n.z + v2.n.z) / 3) * -f;
        return ny > 0.12 || nz > 0.25;
      },
    });
  }

  if (!rig.capabilities.nativeDoors) {
    // Exact per-model door seam coordinates aligned with interior door cards, mirrors & wheel arches!
    const doorSpecs: Record<
      string,
      { yMin: number; yMax: number; xInner: number; fZ0: number; fZ1: number; rZ0: number; rZ1: number }
    > = {
      hilux_2026: { yMin: minY + 0.46, yMax: minY + 1.73, xInner: 0.57, fZ0: 0.16, fZ1: 1.41, rZ0: -0.79, rZ1: 0.15 },
      veloz_2022: { yMin: minY + 0.33, yMax: minY + 1.56, xInner: 0.6, fZ0: -0.06, fZ1: 0.98, rZ0: -1.04, rZ1: -0.07 },
      corolla_cross_2026: { yMin: minY + 0.27, yMax: minY + 1.5, xInner: 0.62, fZ0: -0.21, fZ1: 0.8, rZ0: -0.9, rZ1: -0.22 },
      innova_zenix_2023: { yMin: minY + 0.33, yMax: minY + 1.62, xInner: 0.66, fZ0: -0.08, fZ1: 0.98, rZ0: -1.02, rZ1: -0.09 },
      altis_2018: { yMin: minY + 0.24, yMax: minY + 1.35, xInner: 0.62, fZ0: -0.14, fZ1: 0.9, rZ0: -0.95, rZ1: -0.15 },
      vios_2018: { yMin: minY + 0.23, yMax: minY + 1.38, xInner: 0.62, fZ0: -0.15, fZ1: 0.93, rZ0: -0.89, rZ1: -0.16 },
    };
    const ds = doorSpecs[carId];
    const dYMin = ds ? ds.yMin : minY + H * 0.19;
    const dYMax = ds ? ds.yMax : minY + H * 0.9;
    const xInner = ds ? ds.xInner : halfX * 0.6;
    const xOuter = halfX * 1.06;

    const makeDoorRegion = (
      key: 'doorFL' | 'doorFR' | 'doorRL' | 'doorRR',
      isLeft: boolean,
      zA: number,
      zB: number,
    ): ClipRegion => {
      const zMin = Math.min(carCenter.z + f * zA, carCenter.z + f * zB);
      const zMax = Math.max(carCenter.z + f * zA, carCenter.z + f * zB);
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
          // Reject ONLY flat roof ceiling & flat underbody floor triangles at extreme Y edges
          // so horizontal door sills, mirror caps, handles & window frames stay 100% intact!
          const cy = (v0.p.y + v1.p.y + v2.p.y) / 3;
          const ny = (v0.n.y + v1.n.y + v2.n.y) / 3;
          if (cy > dYMax - 0.05 && ny > 0.72) return false;
          if (cy < dYMin + 0.04 && Math.abs(ny) > 0.78) return false;
          return true;
        },
      };
    };

    const fZ0 = ds ? ds.fZ0 : -halfZ * 0.08;
    const fZ1 = ds ? ds.fZ1 : halfZ * 0.37;
    const rZ0 = ds ? ds.rZ0 : -halfZ * 0.5;
    const rZ1 = ds ? ds.rZ1 : -halfZ * 0.09;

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
      ...allWheelMeshes,
    ]);

    for (const m of allMeshes) {
      if (claimedNative.has(m) || m.userData._fullyReplaced || m.userData._isWheelMesh) continue;
      const ln = (m.name || '').toLowerCase();
      if (ln.startsWith('mech_')) continue;

      const mats = (Array.isArray(m.material) ? m.material : [m.material]).filter(Boolean);
      const matNames = mats.map((x) => (x.name || '').toLowerCase()).join(' ');
      const mStr = `${ln} ${matNames}`;

      // 1. Direct whole-mesh matching for dedicated interior door cards, mirror cameras & tailgate parts
      //    (checked BEFORE material exclusions so e.g. Veloz_Int_DashBlack or SatinSilverTrim stay intact!)
      if (!rig.capabilities.nativeDoors) {
        const isNamedFrontDoor =
          /(?:^|_)door_?fl\b|doorcard_fl|doortrim_fl|v3_doorfl_/.test(ln) ||
          ln === 'sm_int_dash_l_02';
        const isNamedFrontDoorR = /(?:^|_)door_?fr\b|doorcard_fr|doortrim_fr|v3_doorfr_/.test(ln);
        const isNamedRearDoor =
          /(?:^|_)door_?rl\b|doorcard_rl|doortrim_rl|v3_doorrl_|(?:^|_)door_?rr\b|doorcard_rr|doortrim_rr|v3_doorrr_/.test(
            ln,
          );

        if (isNamedFrontDoor || isNamedFrontDoorR) {
          // Always route by actual world X sign so misnamed meshes never jump across the cabin!
          const mc = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
          clippedBuckets[mc.x >= carCenter.x ? 'doorFL' : 'doorFR'].push(m);
          continue;
        }
        if (isNamedRearDoor) {
          // Critical for Hilux where INT_DoorTrim_RL sits at -X and INT_DoorTrim_RR sits at +X!
          const mc = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
          clippedBuckets[mc.x >= carCenter.x ? 'doorRL' : 'doorRR'].push(m);
          continue;
        }
        if (ln.startsWith('veloz_mirrorcam360')) {
          const mc = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
          clippedBuckets[mc.x >= carCenter.x ? 'doorFL' : 'doorFR'].push(m);
          continue;
        }
      }

      if (nativeBuckets.trunk.length === 0) {
        if (
          ln === 'veloz_v3_tailgateinnertrim' ||
          ln === 'veloz_v3_tailgatewindowsill' ||
          ln === 'veloz_badge_veloz' ||
          ln === 'veloz_badge_cross' ||
          ln === 'veloz_badge_cvt_top' ||
          ln.startsWith('sm_badge_hev_tailgate') ||
          ln.startsWith('sm_trim_emblem_rear') ||
          ln === 'sm_trim_plate_rear' ||
          ln === 'innova_rearplateface' ||
          ln === 'innova_rearplateholder' ||
          ln === 'ext_alloyschrome_1'
        ) {
          clippedBuckets.trunk.push(m);
          continue;
        }
      }

      // 2. Skip purely non-panel mechanical, cabin, roof-rail, and wheel-arch meshes
      //    (NOTE: NEVER use substring includes('rim') here — it wrongly skips every 'trim' mesh!)
      if (
        mStr.includes('wheel') ||
        mStr.includes('tire') ||
        mStr.includes('tyre') ||
        hasRimToken(ln) ||
        mStr.includes('brake') ||
        mStr.includes('caliper') ||
        mStr.includes('seat') ||
        ln.includes('dash') ||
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
        mStr.includes('wiper') ||
        mStr.includes('cowl') ||
        mStr.includes('firewall') ||
        mStr.includes('floormat') ||
        mStr.includes('bench') ||
        mStr.includes('shifter') ||
        mStr.includes('grabhandle') ||
        mStr.includes('rearview') ||
        mStr.includes('glovebox') ||
        mStr.includes('roofpanoramic') ||
        mStr.includes('archcloseout') ||
        mStr.includes('skid') ||
        mStr.includes('towhook') ||
        mStr.includes('antenna') ||
        ln.includes('plate_front') ||
        ln.includes('platefront') ||
        ln.includes('frontplate') ||
        ln === 'veloz_cladding_roofrails_trim_1' ||
        ln === 'int_floorcarpet_0' ||
        ln === 'int_floorcarpet_1' ||
        ln === 'int_apillarytrim' ||
        ln === 'ext_blacktrim_1' ||
        ln === 'ext_blacktrim_2' ||
        ln === 'ext_blacktrim_4'
      ) {
        continue;
      }

      const hasPaintMat = mats.some((mat) => carConfig.paintMats.includes(mat.name));
      const isPanelCandidate =
        hasPaintMat ||
        mStr.includes('body') ||
        mStr.includes('bed_tub') ||
        mStr.includes('badge_hilux') ||
        mStr.includes('glass') ||
        mStr.includes('window') ||
        mStr.includes('trim') ||
        mStr.includes('black') ||
        mStr.includes('chrome') ||
        mStr.includes('mirror') ||
        mStr.includes('silver') ||
        mStr.includes('alloy') ||
        mStr.includes('darkbits') ||
        mStr.includes('cladding') ||
        mStr.includes('tailgate') ||
        ln === 'veloz_wheelpockets_twotone' ||
        ln === 'sm_light_drl_01' ||
        ln === 'sm_light_drl_02' ||
        ln === 'cube.005_lens_3_0' ||
        ln.startsWith('object_');
      if (!isPanelCandidate) continue;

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
              ln.startsWith('badge_hilux') ||
              ln === 'trim_chrome_0' ||
              ln === 'trim_blackplastic' ||
              ln === 'trim_glossblack'
            );
          }
          if (
            mStr.includes('headlight') ||
            mStr.includes('windshield') ||
            mStr.includes('grille') ||
            mStr.includes('mirror')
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
    computePivotAndAxis: (
      b: THREE.Box3,
      cleanMeshes: THREE.Mesh[],
    ) => {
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
    } = computePivotAndAxis(b, clean);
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
    (b, cleanMeshes) => {
      const c = b.getCenter(new THREE.Vector3());
      if (rig.capabilities.isPickup) {
        return {
          pivotPos: new THREE.Vector3(c.x, b.min.y + 0.03, c.z),
          axis: 'x',
          maxAngle: -f * THREE.MathUtils.degToRad(88),
        };
      }
      // On Camry, compute trunk hinge from outer painted lid (avoid internal gooseneck hinge arms!)
      let refBox = b;
      if (carId === 'camry_2025') {
        const lidMesh = cleanMeshes.find((m) => (m.name || '').toLowerCase().includes('carpaint'));
        if (lidMesh) refBox = new THREE.Box3().setFromObject(lidMesh);
      }
      const hingeZ = f > 0 ? refBox.max.z - 0.03 : refBox.min.z + 0.03;
      const hingeY = refBox.max.y - 0.03;
      const isTallLiftgate = refBox.max.y - refBox.min.y > carSize.y * 0.34;
      return {
        pivotPos: new THREE.Vector3(c.x, hingeY, hingeZ),
        axis: 'x',
        maxAngle: f * THREE.MathUtils.degToRad(isTallLiftgate ? 76 : 60),
      };
    },
  );

  const makeDoorCfg = (isLeft: boolean) => (b: THREE.Box3, cleanMeshes: THREE.Mesh[]) => {
    const c = b.getCenter(new THREE.Vector3());
    const hingeZ = f > 0 ? b.max.z - 0.04 : b.min.z + 0.04;
    const hingeX = computeDoorHingeX(cleanMeshes, isLeft, b, f);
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
      slideVec: new THREE.Vector3(0, 0.032, -f * 0.36),
    }));
  }

  if (nativeBuckets.steering.length > 0) {
    // 1. Select the circular rim anchor mesh(es) so rear hubs/shrouds/cluster NEVER pull the pivot off-center!
    const getMatNamesLower = (m: THREE.Mesh) => {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      return mats.map((x) => (x?.name || '').toLowerCase()).join(' ');
    };

    let rimAnchors: THREE.Mesh[] = [];
    if (carId === 'fortuner_2025') {
      rimAnchors = nativeBuckets.steering.filter((m) => {
        const mn = getMatNamesLower(m);
        return mn.includes('black_leather') || mn.includes('wood');
      });
    } else if (carId === 'hilux_2026') {
      rimAnchors = nativeBuckets.steering.filter((m) => getMatNamesLower(m).includes('int_stitching'));
    } else if (carId === 'camry_2025') {
      rimAnchors = nativeBuckets.steering.filter((m) =>
        (m.name || '').toLowerCase().includes('dash_leather'),
      );
    } else if (carId === 'corolla_cross_2026') {
      rimAnchors = nativeBuckets.steering.filter((m) => (m.name || '').toLowerCase() === 'sm_int_leather_l');
    } else if (carId === 'innova_zenix_2023') {
      rimAnchors = nativeBuckets.steering.filter((m) => (m.name || '').toLowerCase() === 'object_48');
    } else {
      rimAnchors = nativeBuckets.steering.filter((m) => /_sw_rim\b/i.test(m.name || ''));
    }
    if (rimAnchors.length === 0) rimAnchors = nativeBuckets.steering;

    // 2. Compute exact concentric rim center & exact 2x2 YZ covariance PCA spin axis!
    const rimBox = new THREE.Box3();
    for (const rm of rimAnchors) {
      rm.updateWorldMatrix(true, false);
      rimBox.expandByObject(rm);
    }

    if (!rimBox.isEmpty()) {
      const rimCenter = rimBox.getCenter(new THREE.Vector3());

      let axisY = -Math.sin(THREE.MathUtils.degToRad(20));
      let axisZ = f * Math.cos(THREE.MathUtils.degToRad(20));
      {
        let my = 0;
        let mz = 0;
        let totalVerts = 0;
        const v = new THREE.Vector3();
        for (const rm of rimAnchors) {
          const posAttr = rm.geometry?.attributes?.position;
          if (!posAttr) continue;
          rm.updateWorldMatrix(true, false);
          const mw = rm.matrixWorld;
          const step = Math.max(1, Math.floor(posAttr.count / 3000));
          for (let i = 0; i < posAttr.count; i += step) {
            v.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(mw);
            my += v.y;
            mz += v.z;
            totalVerts++;
          }
        }
        if (totalVerts >= 12) {
          my /= totalVerts;
          mz /= totalVerts;
          let cyy = 0;
          let czz = 0;
          let cyz = 0;
          for (const rm of rimAnchors) {
            const posAttr = rm.geometry?.attributes?.position;
            if (!posAttr) continue;
            const mw = rm.matrixWorld;
            const step = Math.max(1, Math.floor(posAttr.count / 3000));
            for (let i = 0; i < posAttr.count; i += step) {
              v.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(mw);
              const dy = v.y - my;
              const dz = v.z - mz;
              cyy += dy * dy;
              czz += dz * dz;
              cyz += dy * dz;
            }
          }
          const phi = 0.5 * Math.atan2(2 * cyz, cyy - czz);
          let ny = -Math.sin(phi);
          let nz = Math.cos(phi);
          if (nz * f < 0) {
            ny = -ny;
            nz = -nz;
          }
          // Column always tilts downward toward the firewall (ny <= 0)
          if (ny <= -0.05 && ny >= -0.65) {
            axisY = ny;
            axisZ = nz;
          }
        }
      }

      const colAxis = new THREE.Vector3(0, axisY, axisZ).normalize();

      // 3. On Fortuner (wheel welded with speedometer cluster/column) & Hilux (wheel welded with column/stalks),
      //    surgically separate stationary cluster/column/stalk triangles behind the wheel plane so ONLY the wheel spins!
      const depthCutoff =
        carId === 'fortuner_2025' ? 0.125 : carId === 'hilux_2026' ? 0.055 : Infinity;

      const spinningMeshes: THREE.Mesh[] = [];
      for (const sm of nativeBuckets.steering) {
        if (!Number.isFinite(depthCutoff)) {
          spinningMeshes.push(sm);
          continue;
        }
        const geo = sm.geometry;
        const posAttr = geo?.attributes?.position;
        if (!posAttr || !sm.parent) continue;

        sm.updateWorldMatrix(true, false);
        const m = sm.matrixWorld.elements;
        const index = geo.index;
        const triCount = index ? index.count / 3 : posAttr.count / 3;

        let wheelTris = 0;
        let stayTris = 0;
        const wPos: number[] = [];
        const wNrm: number[] = [];
        const wUv: number[] = [];
        const sPos: number[] = [];
        const sNrm: number[] = [];
        const sUv: number[] = [];

        const cx0 = rimCenter.x;
        const cy0 = rimCenter.y;
        const cz0 = rimCenter.z;
        const ay = colAxis.y;
        const az = colAxis.z;
        const maxRadSq = carId === 'hilux_2026' ? 0.205 * 0.205 : Infinity;

        for (let t = 0; t < triCount; t++) {
          const i0 = index ? index.getX(t * 3) : t * 3;
          const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

          const x0 = posAttr.getX(i0), y0 = posAttr.getY(i0), z0 = posAttr.getZ(i0);
          const x1 = posAttr.getX(i1), y1 = posAttr.getY(i1), z1 = posAttr.getZ(i1);
          const x2 = posAttr.getX(i2), y2 = posAttr.getY(i2), z2 = posAttr.getZ(i2);

          const wx = (m[0] * (x0 + x1 + x2) + m[4] * (y0 + y1 + y2) + m[8] * (z0 + z1 + z2)) / 3 + m[12];
          const wy = (m[1] * (x0 + x1 + x2) + m[5] * (y0 + y1 + y2) + m[9] * (z0 + z1 + z2)) / 3 + m[13];
          const wz = (m[2] * (x0 + x1 + x2) + m[6] * (y0 + y1 + y2) + m[10] * (z0 + z1 + z2)) / 3 + m[14];

          const dx = wx - cx0;
          const dy = wy - cy0;
          const dz = wz - cz0;
          const depth = dy * ay + dz * az;
          let inWheel = depth <= depthCutoff;
          if (inWheel && Number.isFinite(maxRadSq)) {
            const ry = dy - depth * ay;
            const rz = dz - depth * az;
            if (dx * dx + ry * ry + rz * rz > maxRadSq) inWheel = false;
          }

          if (inWheel) {
            wheelTris++;
            pushRawTriFromGeo(geo, i0, i1, i2, wPos, wNrm, wUv);
          } else {
            stayTris++;
            pushRawTriFromGeo(geo, i0, i1, i2, sPos, sNrm, sUv);
          }
        }

        if (stayTris === 0) {
          spinningMeshes.push(sm);
        } else if (wheelTris === 0) {
          // Pure instrument cluster / steering column mesh -> leave completely stationary!
        } else {
          const wheelGeo = buildGeometryFromRawArrays(wPos, wNrm, wUv);
          const stayGeo = buildGeometryFromRawArrays(sPos, sNrm, sUv);
          if (wheelGeo && stayGeo) {
            const wheelCopy = new THREE.Mesh(wheelGeo, sm.material);
            wheelCopy.name = `${sm.name}_WheelOnly`;
            wheelCopy.position.copy(sm.position);
            wheelCopy.quaternion.copy(sm.quaternion);
            wheelCopy.scale.copy(sm.scale);
            wheelCopy.castShadow = sm.castShadow;
            wheelCopy.receiveShadow = sm.receiveShadow;
            sm.parent.add(wheelCopy);
            spinningMeshes.push(wheelCopy);

            sm.geometry.dispose();
            sm.geometry = stayGeo;
          } else {
            wheelGeo?.dispose();
            stayGeo?.dispose();
            spinningMeshes.push(sm);
          }
        }
      }

      if (spinningMeshes.length > 0) {
        const sp = createWorldPivot(bodyRoot, 'Rig_SteeringWheel', rimCenter);
        attachMeshesToPivot(sp, spinningMeshes);
        rig.steering = {
          pivot: sp,
          axis: colAxis,
          baseQuat: sp.quaternion.clone(),
          meshes: spinningMeshes,
        };
        rig.capabilities.hasSteering = true;
      }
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
