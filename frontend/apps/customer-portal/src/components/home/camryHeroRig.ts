import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getDevice3DProfile } from '../../lib/deviceTier';

export interface CamryPaintPreset {
  code: string;
  name: string;
  hex: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
}

export const CAMRY_HERO_PAINTS: CamryPaintPreset[] = [
  { code: '3U5', name: 'Đỏ cảm xúc', hex: '#b81622', metalness: 0.48, roughness: 0.05, clearcoat: 1.0 },
  { code: '089', name: 'Trắng ngọc trai', hex: '#eef0f4', metalness: 0.28, roughness: 0.05, clearcoat: 1.0 },
  { code: '218', name: 'Đen ánh kim', hex: '#161a22', metalness: 0.56, roughness: 0.045, clearcoat: 1.0 },
  { code: '1L5', name: 'Xám ánh kim', hex: '#525a64', metalness: 0.72, roughness: 0.09, clearcoat: 1.0 },
  { code: '1H5', name: 'Xám ánh bạc', hex: '#a4abb4', metalness: 0.76, roughness: 0.10, clearcoat: 1.0 },
];

// ============================================================================
// 0. FULL-QUALITY ORIGINAL GLB PRELOADER + WHOLE-SITE LOADING PROGRESS BUS
// ============================================================================
const HERO_MODEL_URL = '/models/camry-2025.glb';
const FALLBACK_TOTAL_BYTES = 9_220_000; // ~8.79 MB original full-res Toyota Camry XV80 GLB

export interface HeroPreloadState {
  progress: number;      // 0..100
  assetLoaded: boolean;  // GLB downloaded & decoded
  sceneReady: boolean;   // First WebGL frame rendered on canvas
  failed: boolean;
}

let sharedDraco: DRACOLoader | null = null;
let cachedHeroGlbBuffer: Promise<ArrayBuffer> | null = null;
let preloadedHeroPromise: Promise<GLTF> | null = null;
const loadState: HeroPreloadState = {
  progress: 0,
  assetLoaded: false,
  sceneReady: false,
  failed: false,
};
const listeners = new Set<(s: HeroPreloadState) => void>();

function yieldToPaint(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== 'undefined') {
      requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 0);
    }
  });
}

function emitLoadState() {
  const snapshot: HeroPreloadState = { ...loadState };
  listeners.forEach((fn) => fn(snapshot));
}

export function getHeroPreloadState(): HeroPreloadState {
  return { ...loadState };
}

export function subscribeHeroLoadState(fn: (s: HeroPreloadState) => void): () => void {
  listeners.add(fn);
  fn({ ...loadState });
  return () => listeners.delete(fn);
}

function getSharedDraco(): DRACOLoader {
  if (!sharedDraco) {
    sharedDraco = new DRACOLoader();
    sharedDraco.setDecoderPath('/draco/');
    sharedDraco.preload();
  }
  return sharedDraco;
}

/**
 * Tải & giữ lâu dài raw ArrayBuffer của `camry-2025.glb` trong RAM (1 lần duy nhất suốt phiên),
 * đảm bảo kể cả khi GPU driver reset cũng parse lại tức thì không tốn mạng.
 */
function fetchHeroGlbBuffer(): Promise<ArrayBuffer> {
  if (!cachedHeroGlbBuffer) {
    cachedHeroGlbBuffer = (async () => {
      const response = await fetch(HERO_MODEL_URL);
      if (!response.ok) throw new Error(`Failed to fetch ${HERO_MODEL_URL}: ${response.status}`);
      const contentLen = Number(response.headers.get('content-length') || 0) || FALLBACK_TOTAL_BYTES;

      if (!response.body) {
        const buf = await response.arrayBuffer();
        loadState.progress = Math.max(loadState.progress, 78);
        emitLoadState();
        return buf;
      }

      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          const pct = Math.min(78, Math.round((received / contentLen) * 78));
          if (pct > loadState.progress) {
            loadState.progress = pct;
            emitLoadState();
          }
        }
      }

      const merged = new Uint8Array(received);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return merged.buffer;
    })().catch((err) => {
      cachedHeroGlbBuffer = null;
      throw err;
    });
  }
  return cachedHeroGlbBuffer;
}

export function preloadCamryHeroAsset(): Promise<GLTF> {
  if (!preloadedHeroPromise) {
    preloadedHeroPromise = (async () => {
      const buffer = await fetchHeroGlbBuffer();
      const loader = new GLTFLoader().setDRACOLoader(getSharedDraco());
      const gltf = await new Promise<GLTF>((resolve, reject) => {
        loader.parse(buffer.slice(0), '/models/', resolve, reject);
      });
      loadState.assetLoaded = true;
      loadState.progress = Math.max(loadState.progress, 90);
      emitLoadState();
      return gltf;
    })().catch((err) => {
      preloadedHeroPromise = null;
      loadState.failed = true;
      loadState.progress = 100;
      emitLoadState();
      throw err;
    });
  }
  return preloadedHeroPromise;
}

function markHeroSceneRendered() {
  loadState.assetLoaded = true;
  loadState.sceneReady = true;
  loadState.progress = 100;
  emitLoadState();
}

function markHeroSceneFailed() {
  loadState.failed = true;
  loadState.progress = 100;
  emitLoadState();
}

// ============================================================================
// 1. TYPES & 20-ASSEMBLY CONFIGURIX BLUEPRINT EXPLOSION DEFINITIONS
// ============================================================================
type AssemblyId =
  | 'chassis'
  | 'body_core'
  | 'cabin_tub'
  | 'seats'
  | 'dashboard'
  | 'engine'
  | 'glass_canopy'
  | 'sunroof'
  | 'hood'
  | 'boot'
  | 'door_FL'
  | 'door_FR'
  | 'door_RL'
  | 'door_RR'
  | 'front_lights'
  | 'rear_lights'
  | 'wheel_FL'
  | 'wheel_FR'
  | 'wheel_RL'
  | 'wheel_RR';

interface ExplodeSpec {
  offset: [number, number, number];
  tiltDeg: [number, number, number];
  arcLift: number;
  ampY: number;
  tiltAmpDeg: number;
  freq: number;
  phase: number;
  startP: number;
  endP: number;
}

interface ExplodeAssembly {
  id: AssemblyId;
  pivot: THREE.Group;
  basePos: THREE.Vector3;
  offset: THREE.Vector3;
  tiltRad: THREE.Vector3;
  arcLift: number;
  ampY: number;
  tiltAmpRad: number;
  freq: number;
  phase: number;
  startP: number;
  endP: number;
  currentT: number;
}

interface HingedPanel {
  pivot: THREE.Group;
  axis: 'x' | 'y' | 'z';
  maxAngle: number;
  mode: 'rotate' | 'slide';
  slideVec?: THREE.Vector3;
  basePos: THREE.Vector3;
  current: number;
}

interface WheelRig {
  id: 'FL' | 'FR' | 'RL' | 'RR';
  steerPivot: THREE.Group;
  spinPivot: THREE.Group;
  isFront: boolean;
  radius: number;
}

interface LightMatEntry {
  mat: THREE.MeshStandardMaterial;
  emissive: THREE.Color;
  origIntensity: number;
}

interface ClipVertex {
  p: THREE.Vector3;
  n: THREE.Vector3;
  uv: THREE.Vector2;
}

interface PolarCamKey {
  p: number;
  thetaDeg: number;
  radius: number;
  elevY: number;
  screenShift: number;
  targetY: number;
  fov: number;
}

// ============================================================================
// 2. LOSSLESS GEOMETRY HELPERS (Hood Clipper + Rear-Wheel L/R Splitter)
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
  const p = new THREE.Vector3(posAttr.getX(idx), posAttr.getY(idx), posAttr.getZ(idx)).applyMatrix4(matWorld);
  const n = nrmAttr
    ? new THREE.Vector3(nrmAttr.getX(idx), nrmAttr.getY(idx), nrmAttr.getZ(idx)).applyMatrix3(normMat).normalize()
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

function splitPolygonByPlane(poly: ClipVertex[], plane: THREE.Plane) {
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
    if (da >= -EPS) inside.push(a);
    else outside.push(a);

    if ((da > EPS && db < -EPS) || (da < -EPS && db > EPS)) {
      const t = THREE.MathUtils.clamp(da / (da - db), 0, 1);
      const mid = lerpVertex(a, b, t);
      inside.push(mid);
      outside.push(mid);
    }
  }
  return { inside, outside };
}

function pushPolyAsTris(poly: ClipVertex[], out: ClipVertex[]) {
  for (let i = 1; i + 1 < poly.length; i++) {
    out.push(poly[0], poly[i], poly[i + 1]);
  }
}

function buildGeoFromWorldVerts(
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

function buildGeoFromRawArrays(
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

// Reusable scratch vectors for zero-allocation triangle culling & wheel splitting
const _sP0 = new THREE.Vector3();
const _sP1 = new THREE.Vector3();
const _sP2 = new THREE.Vector3();
const _sN0 = new THREE.Vector3();
const _sN1 = new THREE.Vector3();
const _sN2 = new THREE.Vector3();
const _sLocalP = new THREE.Vector3();
const _sLocalN = new THREE.Vector3();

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

function pushClipVertsToRaw(
  verts: ClipVertex[],
  invWorld: THREE.Matrix4,
  invNormMat: THREE.Matrix3,
  outPos: number[],
  outNrm: number[],
  outUv: number[],
) {
  for (let i = 0; i < verts.length; i += 1) {
    const v = verts[i];
    _sLocalP.copy(v.p).applyMatrix4(invWorld);
    _sLocalN.copy(v.n).applyMatrix3(invNormMat);
    if (_sLocalN.lengthSq() > 1e-8) _sLocalN.normalize();
    outPos.push(_sLocalP.x, _sLocalP.y, _sLocalP.z);
    outNrm.push(_sLocalN.x, _sLocalN.y, _sLocalN.z);
    outUv.push(v.uv.x, v.uv.y);
  }
}

/**
 * Zero-allocation fast-path wheel splitter: partitions merged L+R rear wheel mesh (polySurface6103_*)
 * without allocating per-vertex Vector3/Vector2 objects!
 */
function splitMergedWheelByX(
  mesh: THREE.Mesh,
  splitX: number,
): { left: THREE.Mesh | null; right: THREE.Mesh | null } {
  const geo = mesh.geometry;
  if (!geo?.attributes?.position || !mesh.parent) return { left: null, right: null };

  mesh.updateWorldMatrix(true, false);
  const m = mesh.matrixWorld.elements;
  const posAttr = geo.attributes.position;
  const index = geo.index;
  const triCount = index ? index.count / 3 : posAttr.count / 3;

  const lPos: number[] = [];
  const lNrm: number[] = [];
  const lUv: number[] = [];
  const rPos: number[] = [];
  const rNrm: number[] = [];
  const rUv: number[] = [];

  for (let t = 0; t < triCount; t += 1) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    const wx0 = m[0] * posAttr.getX(i0) + m[4] * posAttr.getY(i0) + m[8] * posAttr.getZ(i0) + m[12];
    const wx1 = m[0] * posAttr.getX(i1) + m[4] * posAttr.getY(i1) + m[8] * posAttr.getZ(i1) + m[12];
    const wx2 = m[0] * posAttr.getX(i2) + m[4] * posAttr.getY(i2) + m[8] * posAttr.getZ(i2) + m[12];
    if ((wx0 + wx1 + wx2) / 3 >= splitX) {
      pushRawTriFromGeo(geo, i0, i1, i2, lPos, lNrm, lUv);
    } else {
      pushRawTriFromGeo(geo, i0, i1, i2, rPos, rNrm, rUv);
    }
  }

  const leftGeo = buildGeoFromRawArrays(lPos, lNrm, lUv);
  const rightGeo = buildGeoFromRawArrays(rPos, rNrm, rUv);
  if (!leftGeo || !rightGeo) {
    leftGeo?.dispose();
    rightGeo?.dispose();
    return { left: null, right: null };
  }

  const makeCopy = (g: THREE.BufferGeometry, suffix: string) => {
    const copy = new THREE.Mesh(g, mesh.material);
    copy.name = `${mesh.name}_${suffix}`;
    copy.position.copy(mesh.position);
    copy.quaternion.copy(mesh.quaternion);
    copy.scale.copy(mesh.scale);
    copy.castShadow = true;
    copy.receiveShadow = true;
    mesh.parent!.add(copy);
    return copy;
  };

  const left = makeCopy(leftGeo, 'RL');
  const right = makeCopy(rightGeo, 'RR');
  mesh.parent.remove(mesh);
  mesh.geometry.dispose();
  return { left, right };
}

/**
 * 10x faster fast-reject Sutherland-Hodgman hood clipper:
 * 95% of body triangles outside hoodBox bypass all plane-splitting & heap allocations completely!
 */
function extractClippedHood(mesh: THREE.Mesh, hoodBox: THREE.Box3): THREE.Mesh | null {
  const geo = mesh.geometry;
  if (!geo?.attributes?.position) return null;

  mesh.updateWorldMatrix(true, false);
  const mb = new THREE.Box3().setFromObject(mesh);
  if (!mb.intersectsBox(hoodBox)) return null;

  const matWorld = mesh.matrixWorld;
  const invWorld = matWorld.clone().invert();
  const normMat = new THREE.Matrix3().getNormalMatrix(matWorld);
  const invNormMat = new THREE.Matrix3().getNormalMatrix(invWorld);

  const planes = [
    new THREE.Plane(new THREE.Vector3(1, 0, 0), -hoodBox.min.x),
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), hoodBox.max.x),
    new THREE.Plane(new THREE.Vector3(0, 1, 0), -hoodBox.min.y),
    new THREE.Plane(new THREE.Vector3(0, -1, 0), hoodBox.max.y),
    new THREE.Plane(new THREE.Vector3(0, 0, 1), -hoodBox.min.z),
    new THREE.Plane(new THREE.Vector3(0, 0, -1), hoodBox.max.z),
  ];

  const posAttr = geo.attributes.position;
  const nrmAttr = geo.attributes.normal;
  const index = geo.index;
  const triCount = index ? index.count / 3 : posAttr.count / 3;

  const minX = hoodBox.min.x;
  const maxX = hoodBox.max.x;
  const minY = hoodBox.min.y;
  const maxY = hoodBox.max.y;
  const minZ = hoodBox.min.z;
  const maxZ = hoodBox.max.z;

  const hoodVerts: ClipVertex[] = [];
  const remPos: number[] = [];
  const remNrm: number[] = [];
  const remUv: number[] = [];
  const clipRemScratch: ClipVertex[] = [];

  for (let t = 0; t < triCount; t += 1) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

    _sP0.set(posAttr.getX(i0), posAttr.getY(i0), posAttr.getZ(i0)).applyMatrix4(matWorld);
    _sP1.set(posAttr.getX(i1), posAttr.getY(i1), posAttr.getZ(i1)).applyMatrix4(matWorld);
    _sP2.set(posAttr.getX(i2), posAttr.getY(i2), posAttr.getZ(i2)).applyMatrix4(matWorld);

    // Fast AABB reject: 95% of car triangles skip all heap allocations & plane splits!
    if (
      (_sP0.x < minX && _sP1.x < minX && _sP2.x < minX) ||
      (_sP0.x > maxX && _sP1.x > maxX && _sP2.x > maxX) ||
      (_sP0.y < minY && _sP1.y < minY && _sP2.y < minY) ||
      (_sP0.y > maxY && _sP1.y > maxY && _sP2.y > maxY) ||
      (_sP0.z < minZ && _sP1.z < minZ && _sP2.z < minZ) ||
      (_sP0.z > maxZ && _sP1.z > maxZ && _sP2.z > maxZ)
    ) {
      pushRawTriFromGeo(geo, i0, i1, i2, remPos, remNrm, remUv);
      continue;
    }

    if (nrmAttr) {
      _sN0.set(nrmAttr.getX(i0), nrmAttr.getY(i0), nrmAttr.getZ(i0)).applyMatrix3(normMat).normalize();
      _sN1.set(nrmAttr.getX(i1), nrmAttr.getY(i1), nrmAttr.getZ(i1)).applyMatrix3(normMat).normalize();
      _sN2.set(nrmAttr.getX(i2), nrmAttr.getY(i2), nrmAttr.getZ(i2)).applyMatrix3(normMat).normalize();
      if ((_sN0.y + _sN1.y + _sN2.y) / 3 <= 0.36) {
        pushRawTriFromGeo(geo, i0, i1, i2, remPos, remNrm, remUv);
        continue;
      }
    }

    const v0 = readVertex(geo, i0, matWorld, normMat);
    const v1 = readVertex(geo, i1, matWorld, normMat);
    const v2 = readVertex(geo, i2, matWorld, normMat);

    let curIn: ClipVertex[] = [v0, v1, v2];
    const outs: ClipVertex[][] = [];
    for (const pl of planes) {
      if (curIn.length < 3) break;
      const res = splitPolygonByPlane(curIn, pl);
      if (res.outside.length >= 3) outs.push(res.outside);
      curIn = res.inside;
    }

    if (curIn.length >= 3) {
      pushPolyAsTris(curIn, hoodVerts);
      clipRemScratch.length = 0;
      for (const op of outs) pushPolyAsTris(op, clipRemScratch);
      if (clipRemScratch.length >= 3) {
        pushClipVertsToRaw(clipRemScratch, invWorld, invNormMat, remPos, remNrm, remUv);
      }
    } else {
      pushRawTriFromGeo(geo, i0, i1, i2, remPos, remNrm, remUv);
    }
  }

  if (hoodVerts.length < 90 || !mesh.parent) return null;
  const hoodGeo = buildGeoFromWorldVerts(hoodVerts, invWorld, invNormMat);
  const remGeo = buildGeoFromRawArrays(remPos, remNrm, remUv);
  if (!hoodGeo || !remGeo) {
    hoodGeo?.dispose();
    remGeo?.dispose();
    return null;
  }

  const hoodMesh = new THREE.Mesh(hoodGeo, mesh.material);
  hoodMesh.name = `${mesh.name}_hood`;
  hoodMesh.position.copy(mesh.position);
  hoodMesh.quaternion.copy(mesh.quaternion);
  hoodMesh.scale.copy(mesh.scale);
  hoodMesh.castShadow = true;
  hoodMesh.receiveShadow = true;
  mesh.parent.add(hoodMesh);

  mesh.geometry.dispose();
  mesh.geometry = remGeo;
  return hoodMesh;
}

// ============================================================================
// 3. HELPERS & 5-WAVE CONFIGURIX WRAP-AROUND ASSEMBLY TABLE
// ============================================================================
function createWorldPivot(parent: THREE.Object3D, name: string, worldPos: THREE.Vector3) {
  parent.updateMatrixWorld(true);
  const pivot = new THREE.Group();
  pivot.name = name;
  pivot.position.copy(parent.worldToLocal(worldPos.clone()));
  parent.add(pivot);
  pivot.updateMatrixWorld(true);
  return pivot;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * 5-WAVE ARCHITECTURAL EXPLOSION & WRAP-AROUND LOCK-IN (p = 0.06..0.58):
 * Leaves generous cinematic room (p = 0.58..1.00) for:
 *  - Chapter 3 (0.58..0.72): Low dramatic telephoto Engine Bay close-up (Open Hood!)
 *  - Chapter 4 (0.72..0.85): Sweeping Rear-Left 3/4 Cabin shot (Open Driver Doors & Sunroof!)
 *  - Chapter 5 (0.85..1.00): Bright Mist Showroom Finale (100% flush shut, live paint swatches!)
 */
const EXPLODE_SPECS: Record<AssemblyId, ExplodeSpec> = {
  // WAVE 1: Core Anchor & Interior Cabin (0.06..0.28)
  chassis:      { offset: [0.00, 0.04, 0.00],  tiltDeg: [0, 0, 0],     arcLift: 0.00, ampY: 0.015, tiltAmpDeg: 0.3, freq: 0.85, phase: 0.2, startP: 0.06, endP: 0.22 },
  body_core:    { offset: [0.00, 0.24, 0.00],  tiltDeg: [0, 0, 0],     arcLift: 0.00, ampY: 0.024, tiltAmpDeg: 0.5, freq: 0.92, phase: 0.0, startP: 0.08, endP: 0.24 },
  cabin_tub:    { offset: [0.00, 0.92, -0.05], tiltDeg: [0, 0, 0],     arcLift: 0.08, ampY: 0.032, tiltAmpDeg: 0.7, freq: 1.02, phase: 0.8, startP: 0.10, endP: 0.26 },
  seats:        { offset: [0.00, 1.18, -0.14], tiltDeg: [-1.5, 0, 0],  arcLift: 0.12, ampY: 0.038, tiltAmpDeg: 0.9, freq: 1.08, phase: 1.4, startP: 0.12, endP: 0.28 },

  // WAVE 2: Engine Powertrain, Cockpit Dashboard & Rear Boot Deck (0.16..0.35)
  engine:       { offset: [0.00, 1.38, 0.42],  tiltDeg: [-2.0, 0, 0],  arcLift: 0.14, ampY: 0.040, tiltAmpDeg: 1.0, freq: 1.12, phase: 2.3, startP: 0.16, endP: 0.32 },
  dashboard:    { offset: [0.00, 1.72, 0.18],  tiltDeg: [2.0, 0, 0],   arcLift: 0.15, ampY: 0.042, tiltAmpDeg: 1.0, freq: 1.16, phase: 2.9, startP: 0.18, endP: 0.34 },
  boot:         { offset: [0.00, 1.24, -1.68], tiltDeg: [4.5, 0, 0],   arcLift: 0.16, ampY: 0.042, tiltAmpDeg: 1.1, freq: 1.06, phase: 3.8, startP: 0.19, endP: 0.35 },

  // WAVE 3: Top Glass Canopy, Sunroof & Horizontal Floating Hood (0.24..0.42)
  hood:         { offset: [0.00, 1.76, 1.62],  tiltDeg: [-3.0, 0, 0],  arcLift: 0.22, ampY: 0.046, tiltAmpDeg: 1.1, freq: 1.10, phase: 3.1, startP: 0.24, endP: 0.40 },
  glass_canopy: { offset: [0.00, 2.34, -0.06], tiltDeg: [0, 0, 0],     arcLift: 0.14, ampY: 0.048, tiltAmpDeg: 0.8, freq: 0.94, phase: 0.5, startP: 0.25, endP: 0.41 },
  sunroof:      { offset: [0.00, 2.66, -0.14], tiltDeg: [0, 0, 0],     arcLift: 0.18, ampY: 0.052, tiltAmpDeg: 1.0, freq: 1.00, phase: 1.1, startP: 0.26, endP: 0.42 },

  // WAVE 4: Symmetrical Left/Right Wing Doors & Front/Rear LED Clusters (0.31..0.49)
  door_FL:      { offset: [1.52, 0.54, 0.24],  tiltDeg: [0, -5.0, -2.5], arcLift: 0.18, ampY: 0.042, tiltAmpDeg: 1.2, freq: 1.14, phase: 0.9, startP: 0.31, endP: 0.46 },
  door_FR:      { offset: [-1.52, 0.54, 0.24], tiltDeg: [0, 5.0, 2.5],  arcLift: 0.18, ampY: 0.042, tiltAmpDeg: 1.2, freq: 1.18, phase: 2.5, startP: 0.31, endP: 0.46 },
  door_RL:      { offset: [1.48, 0.72, -0.34], tiltDeg: [0, 4.5, -2.5], arcLift: 0.18, ampY: 0.044, tiltAmpDeg: 1.2, freq: 1.08, phase: 1.7, startP: 0.33, endP: 0.48 },
  door_RR:      { offset: [-1.48, 0.72, -0.34],tiltDeg: [0, -4.5, 2.5], arcLift: 0.18, ampY: 0.044, tiltAmpDeg: 1.2, freq: 1.12, phase: 3.6, startP: 0.33, endP: 0.48 },
  front_lights: { offset: [0.00, 0.28, 2.02],  tiltDeg: [0, 0, 0],      arcLift: 0.10, ampY: 0.038, tiltAmpDeg: 0.9, freq: 1.22, phase: 4.5, startP: 0.35, endP: 0.49 },
  rear_lights:  { offset: [0.00, 0.44, -2.02], tiltDeg: [0, 0, 0],      arcLift: 0.10, ampY: 0.038, tiltAmpDeg: 0.9, freq: 1.20, phase: 5.1, startP: 0.35, endP: 0.49 },

  // WAVE 5 (FINAL CONFIGURIX LOCK-IN!): All 4 Upright Wheels Glide Horizontally Inward LAST (0.41..0.57)!
  wheel_FL:     { offset: [1.56, 0.08, 0.32],  tiltDeg: [0, 0, 0],      arcLift: 0.06, ampY: 0.032, tiltAmpDeg: 0.6, freq: 1.02, phase: 0.4, startP: 0.41, endP: 0.54 },
  wheel_FR:     { offset: [-1.56, 0.08, 0.32], tiltDeg: [0, 0, 0],      arcLift: 0.06, ampY: 0.032, tiltAmpDeg: 0.6, freq: 1.08, phase: 1.9, startP: 0.42, endP: 0.55 },
  wheel_RL:     { offset: [1.56, 0.12, -0.32], tiltDeg: [0, 0, 0],      arcLift: 0.06, ampY: 0.032, tiltAmpDeg: 0.6, freq: 1.00, phase: 3.1, startP: 0.43, endP: 0.56 },
  wheel_RR:     { offset: [-1.56, 0.12, -0.32],tiltDeg: [0, 0, 0],      arcLift: 0.06, ampY: 0.032, tiltAmpDeg: 0.6, freq: 1.06, phase: 4.5, startP: 0.44, endP: 0.57 },
};

// ============================================================================
// 4. MEKONG AUTO 3D HERO SHOWCASE CONTROLLER (v5 Full-Res Original GLB + Cinema!)
// ============================================================================
export interface CamryHeroCallbacks {
  onReady?: () => void;
  onError?: (err: Error) => void;
}

export class CamryHeroController {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private timer: THREE.Timer;

  // Lighting & Transparent Architectural Stage (Allows giant MEKONG AUTO watermark behind car!)
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private cabinLight: THREE.PointLight;
  private engineLight: THREE.PointLight;
  private shadowMat: THREE.ShadowMaterial;
  private ringMat: THREE.MeshBasicMaterial;
  private contactShadow: THREE.Mesh;
  private studioEnvTex: THREE.Texture | null = null;
  private lastShadowScroll = -1;
  private lastShadowExplode = -1;
  private lastShadowPanels = -1;
  private lastShadowTs = -1;
  private shadowWarmed = false;
  private basePixelRatio = 1;
  private currentPixelRatio = 1;
  private fastScrubUntil = 0;
  private needsPostScrubShadow = false;

  // Dynamic Vehicle Rig
  private modelRoot: THREE.Group | null = null;
  private modelSize = new THREE.Vector3(2.09, 1.44, 4.92);
  private frontDirZ = 1;
  private assemblies: ExplodeAssembly[] = [];
  private paintMats: THREE.MeshStandardMaterial[] = [];
  private panels: Record<string, HingedPanel | null> = {
    hood: null,
    boot: null,
    doorFL: null,
    doorFR: null,
    doorRL: null,
    doorRR: null,
    sunroof: null,
  };
  private wheels: WheelRig[] = [];
  private steering: { pivot: THREE.Group; axis: THREE.Vector3; baseQuat: THREE.Quaternion } | null = null;
  private headLights: LightMatEntry[] = [];
  private tailLights: LightMatEntry[] = [];
  private cabinLights: LightMatEntry[] = [];
  private spotL: THREE.SpotLight | null = null;
  private spotR: THREE.SpotLight | null = null;
  private beamMat: THREE.ShaderMaterial | null = null;
  private beamL: THREE.Mesh | null = null;
  private beamR: THREE.Mesh | null = null;
  private tailGlowL: THREE.PointLight | null = null;
  private tailGlowR: THREE.PointLight | null = null;

  private polarKeys: PolarCamKey[] = [];

  // Live Runtime State
  private targetScroll = 0;
  private smoothScroll = 0;
  private pointerX = 0;
  private pointerY = 0;
  private smoothPointerX = 0;
  private smoothPointerY = 0;
  private host: HTMLElement | null = null;
  private attached = false;
  private paused = false;
  private modelLoaded = false;
  private sceneStartElapsed: number | null = null;
  private activePaint: CamryPaintPreset = CAMRY_HERO_PAINTS[0];
  private panelEntries: [string, HingedPanel][] = [];
  private readonly panelTargets: Record<string, number> = {
    hood: 0,
    doorFL: 0,
    doorRL: 0,
    sunroof: 0,
    doorFR: 0,
    doorRR: 0,
    boot: 0,
  };
  private readonly sampledKey: PolarCamKey = {
    p: 0,
    thetaDeg: -68,
    radius: 10,
    elevY: 2.5,
    screenShift: 0,
    targetY: 1,
    fov: 36,
  };
  private freeOrbit = false;
  private orbitIntroActive = false;
  private orbitZoomTarget: number | null = null;
  private orbitExplodeCurrent = 0;
  private orbitExplodeTarget = 0;
  private orbitTargetYGoal: number | null = null;
  private reducedMotion = false;
  private headLevelCurrent = 0;
  private idleWheelSpin = 0;
  private disposed = false;

  // Reusable colors & vectors
  private readonly darkKeyCol = new THREE.Color(0xfff7ee);
  private readonly lightKeyCol = new THREE.Color(0xffffff);
  private readonly darkFillCol = new THREE.Color(0x4b7cf8);
  private readonly lightFillCol = new THREE.Color(0xe6eeff);
  private readonly darkHemiSky = new THREE.Color(0xc5d8ff);
  private readonly lightHemiSky = new THREE.Color(0xffffff);
  private readonly darkHemiGnd = new THREE.Color(0x161b26);
  private readonly lightHemiGnd = new THREE.Color(0xd2d8e2);
  private readonly darkRingCol = new THREE.Color(0x3b6df6);
  private readonly lightRingCol = new THREE.Color(0x94a3b8);
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpTgt = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpSteerQuat = new THREE.Quaternion();
  private readonly tmpOffset = new THREE.Vector3();
  private readonly orbitIntroPos = new THREE.Vector3();
  private readonly orbitIntroTarget = new THREE.Vector3();
  private readonly onContextLost = (e: Event) => {
    e.preventDefault();
    invalidateSharedHeroController(this);
    if (!this.modelLoaded) {
      markHeroSceneFailed();
    }
  };
  private readonly onOrbitStart = () => {
    this.orbitIntroActive = false;
    this.orbitZoomTarget = null;
    this.orbitTargetYGoal = null;
  };
  private readonly onCanvasWheel = (e: WheelEvent) => {
    if (!this.freeOrbit) return;
    e.preventDefault();
    e.stopImmediatePropagation(); // Replace OrbitControls' discrete wheel step with smooth damped zoom
    this.orbitIntroActive = false;
    this.orbitTargetYGoal = null;

    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 32;
    else if (e.deltaMode === 2) dy *= 400;
    dy = THREE.MathUtils.clamp(dy, -220, 220);

    const minD = this.controls.minDistance || 3.2;
    const maxD = this.controls.maxDistance || 16.5;
    if (this.orbitZoomTarget === null) {
      this.orbitZoomTarget = this.camera.position.distanceTo(this.controls.target);
    }
    this.orbitZoomTarget = THREE.MathUtils.clamp(
      this.orbitZoomTarget * Math.exp(dy * 0.00115),
      minD,
      maxD,
    );
  };

  constructor(canvas: HTMLCanvasElement, reducedMotion: boolean, callbacks: CamryHeroCallbacks = {}) {
    this.canvas = canvas;
    this.reducedMotion = reducedMotion;
    const deviceProfile = getDevice3DProfile();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: deviceProfile.antialias,
      powerPreference: 'high-performance',
      alpha: true,
    });
    this.renderer.setClearColor(0x000000, 0);
    // Thích ứng pixelRatio theo phân tầng thiết bị (low: 1x, mid: 1.25x, high: 1.5x)
    this.basePixelRatio = Math.min(window.devicePixelRatio || 1, deviceProfile.maxPixelRatio);
    this.currentPixelRatio = this.basePixelRatio;
    this.renderer.setPixelRatio(this.basePixelRatio);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.shadowMap.enabled = deviceProfile.enableShadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Chỉ cập nhật shadow map khi bộ phận xe thực sự chuyển động -> giảm ~50% tải GPU lúc xe đứng yên!
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = deviceProfile.enableShadows;

    this.scene = new THREE.Scene();
    this.scene.background = null;
    this.scene.environmentIntensity = 0.98;

    this.camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.05, 95);
    this.camera.position.set(-8.6, 2.8, 3.6);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.85;
    this.controls.enableZoom = false; // Enabled dynamically only during 360° Free Orbit mode (touch pinch)
    this.controls.enablePan = false;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minPolarAngle = Math.PI * 0.12;
    this.controls.enabled = false;
    this.controls.addEventListener('start', this.onOrbitStart);
    this.canvas.addEventListener('wheel', this.onCanvasWheel, { passive: false, capture: true });
    this.canvas.addEventListener('webglcontextlost', this.onContextLost, false);

    this.hemiLight = new THREE.HemisphereLight(0xc5d8ff, 0x161b26, 0.58);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff7ee, 2.85);
    this.keyLight.position.set(5.4, 9.2, 5.6);
    this.keyLight.castShadow = deviceProfile.enableShadows;
    if (deviceProfile.enableShadows && deviceProfile.shadowMapSize > 0) {
      this.keyLight.shadow.mapSize.set(deviceProfile.shadowMapSize, deviceProfile.shadowMapSize);
      this.keyLight.shadow.camera.left = -5.4;
      this.keyLight.shadow.camera.right = 5.4;
      this.keyLight.shadow.camera.top = 5.4;
      this.keyLight.shadow.camera.bottom = -5.4;
      this.keyLight.shadow.camera.near = 1;
      this.keyLight.shadow.camera.far = 24;
      this.keyLight.shadow.bias = -0.00025;
      this.keyLight.shadow.normalBias = 0.03;
    }
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0x4b7cf8, 1.15);
    this.fillLight.position.set(-6.4, 4.0, 3.6);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(0xdbeafe, 1.72);
    this.rimLight.position.set(-3.6, 5.8, -6.8);
    this.scene.add(this.rimLight);

    this.cabinLight = new THREE.PointLight(0xfff1dc, 1.8, 4.8, 2);
    this.cabinLight.position.set(0, 1.18, 0.05);
    this.scene.add(this.cabinLight);

    // Subtle under-hood studio inspection light illuminating the 95-part Hybrid engine bay when hood opens
    this.engineLight = new THREE.PointLight(0xf4f8ff, 0, 3.2, 1.8);
    this.engineLight.position.set(0, 1.22, 1.48);
    this.scene.add(this.engineLight);

    this.shadowMat = new THREE.ShadowMaterial({ opacity: 0.34 });
    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), this.shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.002;
    shadowPlane.receiveShadow = true;
    shadowPlane.matrixAutoUpdate = false;
    shadowPlane.updateMatrix();
    this.scene.add(shadowPlane);

    this.ringMat = new THREE.MeshBasicMaterial({
      color: this.darkRingCol.clone(),
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.90, 2.95, 96), this.ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.001;
    ring.matrixAutoUpdate = false;
    ring.updateMatrix();
    this.scene.add(ring);

    this.contactShadow = this.makeContactShadow();
    this.scene.add(this.contactShadow);

    this.timer = new THREE.Timer();
    this.timer.connect(document);

    this.loadCamry(callbacks);
  }

  private makeContactShadow(): THREE.Mesh {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(128, 128, 20, 128, 128, 124);
    g.addColorStop(0, 'rgba(0,0,0,0.58)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 5.8),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.35 }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.0015;
    return mesh;
  }

  private async loadCamry(callbacks: CamryHeroCallbacks) {
    try {
      const gltf = await preloadCamryHeroAsset();
      preloadedHeroPromise = null;
      if (this.disposed) return;

      // Nhường 1 frame để màn hình loading vẽ mượt không khựng trước khi bake môi trường & dựng rig
      await yieldToPaint();
      if (this.disposed) return;

      if (!this.studioEnvTex) {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const room = new RoomEnvironment();
        this.studioEnvTex = pmrem.fromScene(room, 0.04).texture;
        room.dispose();
        pmrem.dispose();
        this.scene.environment = this.studioEnvTex;
      }

      await yieldToPaint();
      if (this.disposed) return;

      const root = gltf.scene;
      root.updateMatrixWorld(true);

      const rawBox = new THREE.Box3().setFromObject(root);
      const rawCenter = rawBox.getCenter(new THREE.Vector3());
      root.position.set(-rawCenter.x, -rawBox.min.y, -rawCenter.z);
      this.scene.add(root);
      root.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(root);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      this.modelRoot = root;
      this.modelSize.copy(size);

      const engBox = new THREE.Box3();
      root.traverse((o) => {
        if (o instanceof THREE.Mesh && (o.name || '').toLowerCase().startsWith('mech_eng_')) {
          engBox.expandByObject(o);
        }
      });
      this.frontDirZ = !engBox.isEmpty() && engBox.getCenter(new THREE.Vector3()).z < 0 ? -1 : 1;

      this.contactShadow.scale.set(size.x * 0.88, size.z * 0.40, 1);
      this.cabinLight.position.set(0, box.min.y + size.y * 0.78, 0);
      this.engineLight.position.set(0, box.min.y + size.y * 0.92, center.z + this.frontDirZ * size.z * 0.31);

      await yieldToPaint();
      if (this.disposed) return;

      this.buildCamryAssembliesAndRig(root, box, center, size, engBox);
      this.applyPaint(this.activePaint); // Default Emotional Red ('Đỏ cảm xúc') from Frame 1!
      this.buildDynamicLights(root, box, center, size);
      this.buildPolarOrbitTrack(size);

      await yieldToPaint();
      if (this.disposed) return;

      this.modelLoaded = true;
      this.sceneStartElapsed = null;
      this.applyStaggeredExplode(this.smoothScroll, 0);
      const nightT = smoothstep(0.54, 0.60, this.smoothScroll) * (1 - smoothstep(0.84, 0.92, this.smoothScroll));
      this.applyThreeActLighting(1 - nightT, this.computeAvgExplode());
      this.applyOrbitalCamera(this.smoothScroll, 0, 1);
      this.renderer.shadowMap.needsUpdate = true;

      // Compile shaders asynchronously using KHR_parallel_shader_compile so the preloader stays silky 60fps!
      await this.renderer.compileAsync(this.scene, this.camera);
      if (this.disposed) return;
      this.renderer.render(this.scene, this.camera);

      if (this.attached && !this.paused) {
        this.renderer.setAnimationLoop(this.animate);
      } else {
        this.renderer.setAnimationLoop(null);
        this.timer.disconnect();
      }

      requestAnimationFrame(() => {
        if (this.disposed) return;
        markHeroSceneRendered();
        callbacks.onReady?.();
      });
    } catch (err) {
      if (!this.disposed) {
        markHeroSceneRendered();
        callbacks.onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    }
  }

  private buildCamryAssembliesAndRig(
    root: THREE.Group,
    box: THREE.Box3,
    center: THREE.Vector3,
    size: THREE.Vector3,
    engBox: THREE.Box3,
  ) {
    const f = this.frontDirZ;

    // 1. Collect all meshes first, and losslessly split merged L+R rear wheels (polySurface6103_*) by X!
    const rawMeshes: THREE.Mesh[] = [];
    root.traverse((o) => {
      if (o instanceof THREE.Mesh) rawMeshes.push(o);
    });

    const allMeshes: THREE.Mesh[] = [];
    for (const m of rawMeshes) {
      const ln = (m.name || '').toLowerCase();
      if (ln.startsWith('polysurface6103_')) {
        const { left, right } = splitMergedWheelByX(m, center.x);
        if (left) allMeshes.push(left);
        if (right) allMeshes.push(right);
        if (!left && !right) allMeshes.push(m);
      } else {
        allMeshes.push(m);
      }
    }

    const hingedBuckets: Record<string, THREE.Mesh[]> = {
      hood: [],
      boot: [],
      doorFL: [],
      doorFR: [],
      doorRL: [],
      doorRR: [],
      sunroof: [],
      steering: [],
    };
    const wheelQuads: Record<'FL' | 'FR' | 'RL' | 'RR', { spin: THREE.Mesh[]; caliper: THREE.Mesh[] }> = {
      FL: { spin: [], caliper: [] },
      FR: { spin: [], caliper: [] },
      RL: { spin: [], caliper: [] },
      RR: { spin: [], caliper: [] },
    };
    const meshAssemblies: Record<string, THREE.Mesh[]> = {
      chassis: [],
      body_core: [],
      cabin_tub: [],
      seats: [],
      dashboard: [],
      engine: [],
      glass_canopy: [],
      front_lights: [],
      rear_lights: [],
    };

    const paintSet = new Set<THREE.MeshStandardMaterial>();
    const seenHead = new Set<THREE.Material>();
    const seenTail = new Set<THREE.Material>();
    const seenCabin = new Set<THREE.Material>();

    for (const m of allMeshes) {
      const ln = (m.name || '').toLowerCase();
      // Không đổ bóng bằng các chi tiết nhỏ bên trong cabin/động cơ/kính -> giảm ~65% tam giác shadow pass!
      const isInnerOrGlass =
        ln.startsWith('camry_in_') ||
        ln.startsWith('mech_eng_') ||
        ln.startsWith('glass_') ||
        ln.includes('windows') ||
        ln.includes('bolt');
      m.castShadow = !isInnerOrGlass;
      m.receiveShadow = true;

      const mats = (Array.isArray(m.material) ? m.material : [m.material]).filter(Boolean);
      const mNames = mats.map((mt) => (mt.name || '').toLowerCase()).join(' ');

      for (const mt of mats) {
        if (!(mt instanceof THREE.MeshStandardMaterial)) continue;
        const mn = (mt.name || '').toLowerCase();
        if (mt.name === 'CarPaint') paintSet.add(mt);

        if (/(dash_screen|seat_screen|door_light)/.test(mn) && !seenCabin.has(mt)) {
          seenCabin.add(mt);
          this.cabinLights.push({
            mat: mt,
            emissive: new THREE.Color(0xfff4de),
            origIntensity: mt.emissiveIntensity ?? 1.0,
          });
        } else if (/(red_glass|brakelight)/.test(mn) && !seenTail.has(mt)) {
          seenTail.add(mt);
          this.tailLights.push({
            mat: mt,
            emissive: new THREE.Color(0xff1422),
            origIntensity: mt.emissiveIntensity ?? 1.0,
          });
        } else if (/(light_frost|glow|decal_light|glass_light)/.test(mn) && !seenHead.has(mt)) {
          if (ln.includes('headlight')) {
            seenHead.add(mt);
            this.headLights.push({
              mat: mt,
              emissive: new THREE.Color(0xf2f7ff),
              origIntensity: mt.emissiveIntensity ?? 1.0,
            });
          }
        }
      }

      // 1. Main Painted Body Shell + Clean Sutherland-Hodgman Hood Split
      if (ln.includes('carbody_mesh_carpaint')) {
        const halfX = size.x * 0.5;
        const halfZ = size.z * 0.5;
        const hoodW = engBox.isEmpty() ? halfX * 0.62 : Math.min(halfX * 0.64, (engBox.max.x - engBox.min.x) * 0.56);
        const hoodYMin = engBox.isEmpty() ? box.min.y + size.y * 0.44 : Math.max(box.min.y + size.y * 0.42, engBox.max.y - 0.05);
        const zNear = center.z + f * halfZ * 0.44;
        const zFar = center.z + f * halfZ * 0.89;
        const hBox = new THREE.Box3(
          new THREE.Vector3(center.x - hoodW, hoodYMin, Math.min(zNear, zFar)),
          new THREE.Vector3(center.x + hoodW, box.min.y + size.y * 0.80, Math.max(zNear, zFar)),
        );
        const hoodMesh = extractClippedHood(m, hBox);
        if (hoodMesh) hingedBuckets.hood.push(hoodMesh);
        meshAssemblies.body_core.push(m);
        continue;
      }

      // 2. OEM Articulated Doors, Trunk, Sunroof Shade, Steering Wheel
      if (ln.startsWith('camry_ex_fl_door')) { hingedBuckets.doorFL.push(m); continue; }
      if (ln.startsWith('camry_ex_fr_door')) { hingedBuckets.doorFR.push(m); continue; }
      if (ln.startsWith('camry_ex_rl_door')) { hingedBuckets.doorRL.push(m); continue; }
      if (ln.startsWith('camry_ex_rr_door')) { hingedBuckets.doorRR.push(m); continue; }
      if (ln.startsWith('camry_ex_boot_door')) { hingedBuckets.boot.push(m); continue; }
      if (ln.startsWith('moon_door')) { hingedBuckets.sunroof.push(m); continue; }
      if (ln.startsWith('camry_in_steering_wheel')) { hingedBuckets.steering.push(m); continue; }

      // 3. Solid LED Headlight & Taillight Clusters (Keep thin garnish wires cleanly on body_core!)
      if (ln.startsWith('camry_ex_headlight')) { meshAssemblies.front_lights.push(m); continue; }
      if (ln.startsWith('camry_ex_taillight') || ln.startsWith('camry_ex_rear_indicator')) {
        meshAssemblies.rear_lights.push(m); continue;
      }

      // 4. Roof Glass Canopy & Sunroof Frame Hardware (ALL verified roof-height parts!)
      if (
        ln.startsWith('glass_') ||
        ln.startsWith('mech_v_') ||
        ln.startsWith('suspension_') ||
        ln === 'polysurface5638_bolt_0' ||
        (ln.startsWith('camry_ex_carbody') && ln.includes('windows'))
      ) {
        meshAssemblies.glass_canopy.push(m); continue;
      }

      // 5. Full 95-Part Hybrid Engine Bay
      if (ln.startsWith('mech_eng_')) { meshAssemblies.engine.push(m); continue; }

      // 6. Underbody, Suspension Arms & Dual Exhaust Chassis
      if (ln.startsWith('mech_under_') || ln.startsWith('mech_susp_') || ln.startsWith('mech_exhaust_')) {
        meshAssemblies.chassis.push(m); continue;
      }

      // 7. Interior Suites: Golden Seats, Cockpit Dashboard/Console, Cabin Tub
      if (ln.startsWith('camry_in_seat') || ln.startsWith('camry_rear_armrest')) {
        meshAssemblies.seats.push(m); continue;
      }
      if (
        ln.startsWith('camry_in_dashboard') ||
        ln.startsWith('camry_in_centre') ||
        ln.startsWith('camry_in_gear') ||
        ln.startsWith('camry_in_pedals')
      ) {
        meshAssemblies.dashboard.push(m); continue;
      }
      if (ln.startsWith('camry_in_')) { meshAssemblies.cabin_tub.push(m); continue; }

      // 8. All 4 Symmetric High-Res OEM Wheels, Calipers, Rotors & Inner Hub Backing Discs
      if (
        ln.startsWith('polysurface') &&
        (mNames.includes('wheel_') ||
          mNames.includes('tire') ||
          mNames.includes('caliper') ||
          mNames.includes('rotor') ||
          mNames.includes('black'))
      ) {
        const wb = new THREE.Box3().setFromObject(m);
        const wc = wb.getCenter(new THREE.Vector3());
        if (wc.y <= box.min.y + size.y * 0.52 && Math.abs(wc.x - center.x) >= size.x * 0.22) {
          const q = (((wc.z - center.z) * f >= 0 ? 'F' : 'R') + (wc.x >= center.x ? 'L' : 'R')) as
            | 'FL'
            | 'FR'
            | 'RL'
            | 'RR';
          const isStaticHub = ln.includes('caliper') || mNames.includes('caliper') || mNames.includes('black');
          wheelQuads[q][isStaticHub ? 'caliper' : 'spin'].push(m);
          continue;
        }
      }

      // 9. Remaining Exterior Painted/Trim Monocoque
      meshAssemblies.body_core.push(m);
    }

    this.paintMats = [...paintSet];

    const registerAssembly = (id: AssemblyId, children: THREE.Object3D[]) => {
      if (children.length === 0) return;
      const ab = new THREE.Box3();
      children.forEach((c) => ab.expandByObject(c));
      if (ab.isEmpty()) return;

      const restCenter = ab.getCenter(new THREE.Vector3());
      const pivot = createWorldPivot(root, `Explode_${id}`, restCenter);
      children.forEach((c) => pivot.attach(c));

      const spec = EXPLODE_SPECS[id];
      this.assemblies.push({
        id,
        pivot,
        basePos: pivot.position.clone(),
        offset: new THREE.Vector3(spec.offset[0], spec.offset[1], spec.offset[2] * f),
        tiltRad: new THREE.Vector3(
          THREE.MathUtils.degToRad(spec.tiltDeg[0]),
          THREE.MathUtils.degToRad(spec.tiltDeg[1]),
          THREE.MathUtils.degToRad(spec.tiltDeg[2]),
        ),
        arcLift: spec.arcLift,
        ampY: spec.ampY,
        tiltAmpRad: THREE.MathUtils.degToRad(spec.tiltAmpDeg),
        freq: spec.freq,
        phase: spec.phase,
        startP: spec.startP,
        endP: spec.endP,
        currentT: this.reducedMotion ? 0 : 1,
      });
    };

    // Build 4 Concentric Wheel Assemblies
    for (const qKey of ['FL', 'FR', 'RL', 'RR'] as const) {
      const g = wheelQuads[qKey];
      if (g.spin.length === 0 && g.caliper.length === 0) continue;
      const wb = new THREE.Box3();
      (g.spin.length > 0 ? g.spin : g.caliper).forEach((m) => wb.expandByObject(m));
      const wc = wb.getCenter(new THREE.Vector3());
      const ws = wb.getSize(new THREE.Vector3());

      const steerPivot = createWorldPivot(root, `Camry_WheelSteer_${qKey}`, wc);
      const spinPivot = new THREE.Group();
      spinPivot.name = `Camry_WheelSpin_${qKey}`;
      steerPivot.add(spinPivot);
      steerPivot.updateMatrixWorld(true);
      g.caliper.forEach((m) => steerPivot.attach(m));
      g.spin.forEach((m) => spinPivot.attach(m));

      this.wheels.push({
        id: qKey,
        steerPivot,
        spinPivot,
        isFront: qKey.startsWith('F'),
        radius: Math.max(0.26, Math.min(0.42, ws.y * 0.5)),
      });
      registerAssembly(`wheel_${qKey}` as AssemblyId, [steerPivot]);
    }

    // CRITICAL FIX: Attach hingePivot into ExplodePivot BEFORE capturing local basePos!
    // (Prevents sunroof slide basePos from doubling Y = 1.38 + 1.38 = 2.76m floating in the sky!)
    const makePanelAndAssembly = (
      panelKey: string,
      assemblyId: AssemblyId,
      meshes: THREE.Mesh[],
      cfg: (b: THREE.Box3) => { pos: THREE.Vector3; axis: 'x' | 'y' | 'z'; maxAngle: number; mode?: 'rotate' | 'slide'; slideVec?: THREE.Vector3 },
    ) => {
      if (meshes.length === 0) return;
      const b = new THREE.Box3();
      meshes.forEach((m) => b.expandByObject(m));
      const c = cfg(b);
      const hingePivot = createWorldPivot(root, `Camry_Panel_${panelKey}`, c.pos);
      meshes.forEach((m) => hingePivot.attach(m));

      registerAssembly(assemblyId, [hingePivot]);

      this.panels[panelKey] = {
        pivot: hingePivot,
        axis: c.axis,
        maxAngle: c.maxAngle,
        mode: c.mode ?? 'rotate',
        slideVec: c.slideVec,
        basePos: hingePivot.position.clone(),
        current: 0,
      };
    };

    makePanelAndAssembly('hood', 'hood', hingedBuckets.hood, (b) => ({
      pos: new THREE.Vector3(b.getCenter(new THREE.Vector3()).x, b.max.y - 0.04, f > 0 ? b.min.z + 0.03 : b.max.z - 0.03),
      axis: 'x',
      maxAngle: -f * THREE.MathUtils.degToRad(49),
    }));
    makePanelAndAssembly('boot', 'boot', hingedBuckets.boot, (b) => ({
      pos: new THREE.Vector3(b.getCenter(new THREE.Vector3()).x, b.max.y - 0.03, f > 0 ? b.max.z - 0.04 : b.min.z + 0.04),
      axis: 'x',
      maxAngle: f * THREE.MathUtils.degToRad(54),
    }));
    const doorCfg = (isLeft: boolean) => (b: THREE.Box3) => ({
      pos: new THREE.Vector3(isLeft ? b.max.x - 0.06 : b.min.x + 0.06, b.getCenter(new THREE.Vector3()).y, f > 0 ? b.max.z - 0.05 : b.min.z + 0.05),
      axis: 'y' as const,
      maxAngle: (isLeft ? -f : f) * THREE.MathUtils.degToRad(58),
    });
    makePanelAndAssembly('doorFL', 'door_FL', hingedBuckets.doorFL, doorCfg(true));
    makePanelAndAssembly('doorFR', 'door_FR', hingedBuckets.doorFR, doorCfg(false));
    makePanelAndAssembly('doorRL', 'door_RL', hingedBuckets.doorRL, doorCfg(true));
    makePanelAndAssembly('doorRR', 'door_RR', hingedBuckets.doorRR, doorCfg(false));
    makePanelAndAssembly('sunroof', 'sunroof', hingedBuckets.sunroof, (b) => ({
      pos: b.getCenter(new THREE.Vector3()),
      axis: 'z',
      maxAngle: 0,
      mode: 'slide',
      slideVec: new THREE.Vector3(0, 0.025, -f * 0.36),
    }));

    const dashboardChildren: THREE.Object3D[] = [...meshAssemblies.dashboard];
    if (hingedBuckets.steering.length > 0) {
      // Use the circular leather rim mesh for exact concentric pivot center & exact PCA column axis!
      // (Avoids rear hub shroud shifting the pivot off-center and fixes the inverted +sin tilt wobble.)
      const rimMesh =
        hingedBuckets.steering.find((m) => (m.name || '').toLowerCase().includes('dash_leather')) ??
        hingedBuckets.steering.find((m) => (m.name || '').toLowerCase().includes('stitches')) ??
        hingedBuckets.steering[0];

      const rimBox = new THREE.Box3().setFromObject(rimMesh);
      const rimCenter = rimBox.getCenter(new THREE.Vector3());

      // Exact 2x2 YZ covariance PCA on the leather rim vertices -> smallest eigenvector = true spin axis
      let axisY = -Math.sin(THREE.MathUtils.degToRad(19.3));
      let axisZ = f * Math.cos(THREE.MathUtils.degToRad(19.3));
      const posAttr = rimMesh.geometry?.attributes?.position;
      if (posAttr && posAttr.count >= 12) {
        rimMesh.updateWorldMatrix(true, false);
        const mw = rimMesh.matrixWorld;
        const v = new THREE.Vector3();
        let my = 0;
        let mz = 0;
        const n = posAttr.count;
        for (let i = 0; i < n; i++) {
          v.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(mw);
          my += v.y;
          mz += v.z;
        }
        my /= n;
        mz /= n;
        let cyy = 0;
        let czz = 0;
        let cyz = 0;
        for (let i = 0; i < n; i++) {
          v.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(mw);
          const dy = v.y - my;
          const dz = v.z - mz;
          cyy += dy * dy;
          czz += dz * dz;
          cyz += dy * dz;
        }
        // Largest eigenvector angle in YZ plane lies along the rim; perpendicular (-sin, cos) is the column axis
        const phi = 0.5 * Math.atan2(2 * cyz, cyy - czz);
        let ny = -Math.sin(phi);
        let nz = Math.cos(phi);
        if (nz * f < 0) {
          ny = -ny;
          nz = -nz;
        }
        axisY = ny;
        axisZ = nz;
      }

      const sp = createWorldPivot(root, 'Camry_SteeringWheel', rimCenter);
      hingedBuckets.steering.forEach((m) => sp.attach(m));
      this.steering = {
        pivot: sp,
        axis: new THREE.Vector3(0, axisY, axisZ).normalize(),
        baseQuat: sp.quaternion.clone(),
      };
      dashboardChildren.push(sp);
    }

    registerAssembly('chassis', meshAssemblies.chassis);
    registerAssembly('body_core', meshAssemblies.body_core);
    registerAssembly('cabin_tub', meshAssemblies.cabin_tub);
    registerAssembly('seats', meshAssemblies.seats);
    registerAssembly('dashboard', dashboardChildren);
    registerAssembly('engine', meshAssemblies.engine);
    registerAssembly('glass_canopy', meshAssemblies.glass_canopy);
    registerAssembly('front_lights', meshAssemblies.front_lights);
    registerAssembly('rear_lights', meshAssemblies.rear_lights);

    // Disable shadow casting on tiny hidden interior/engine/lamp/glass sub-meshes (cuts shadow pass >60% with identical visual shadow!)
    const noShadowIds = new Set<AssemblyId>([
      'cabin_tub',
      'dashboard',
      'engine',
      'glass_canopy',
      'front_lights',
      'rear_lights',
    ]);
    for (const part of this.assemblies) {
      if (!noShadowIds.has(part.id)) continue;
      part.pivot.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.castShadow = false;
      });
    }

    this.panelEntries = Object.entries(this.panels).filter(
      (entry): entry is [string, HingedPanel] => entry[1] !== null,
    );

    // Tối ưu không suy hao chất lượng:
    // 1) Bật forceSinglePass cho kính/đèn trong suốt DoubleSide (tránh vẽ 2 lượt mặt sau + mặt trước)
    // 2) Gộp các mesh tĩnh cùng material trực tiếp trong từng cụm (giảm từ ~859 -> ~200 draw call/frame!)
    // 3) Khóa matrixAutoUpdate cho toàn bộ leaf mesh (chỉ 20 pivot chính tự tính ma trận mỗi frame)
    const mergeStaticSiblings = (container: THREE.Object3D) => {
      const buckets = new Map<string, { mat: THREE.Material; castShadow: boolean; receiveShadow: boolean; renderOrder: number; meshes: THREE.Mesh[] }>();
      const matIds = new Map<THREE.Material, number>();
      let nextMatId = 1;

      for (const child of container.children) {
        if (!(child instanceof THREE.Mesh)) continue;
        if (child.children.length > 0) continue;
        if (!child.geometry || Array.isArray(child.material) || !child.material) continue;
        if ((child as THREE.SkinnedMesh).isSkinnedMesh) continue;
        if (child.morphTargetInfluences && child.morphTargetInfluences.length > 0) continue;
        // Chỉ gộp nhóm mesh nhỏ (<= 4.500 đỉnh -> chiếm ~94% số mesh nhưng chỉ ~27% lượng đỉnh):
        // giảm ~75% draw call mà khởi tạo nhanh hơn gấp 4 lần, không gây khựng lúc F5!
        const posCount = child.geometry.attributes.position?.count ?? 0;
        if (posCount === 0 || posCount > 4500) continue;
        child.updateMatrix();
        if (child.matrix.determinant() < 0) continue;

        let mid = matIds.get(child.material);
        if (mid === undefined) {
          mid = nextMatId++;
          matIds.set(child.material, mid);
        }
        const attrSig = Object.keys(child.geometry.attributes).sort().join(',');
        const indexed = child.geometry.index ? 'i' : 'n';
        const key = `${mid}|${child.castShadow ? 1 : 0}|${child.receiveShadow ? 1 : 0}|${child.renderOrder}|${indexed}|${attrSig}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            mat: child.material,
            castShadow: child.castShadow,
            receiveShadow: child.receiveShadow,
            renderOrder: child.renderOrder,
            meshes: [],
          };
          buckets.set(key, bucket);
        }
        bucket.meshes.push(child);
      }

      for (const bucket of buckets.values()) {
        if (bucket.meshes.length < 2) continue;
        const bakedGeos: THREE.BufferGeometry[] = [];
        try {
          for (const m of bucket.meshes) {
            m.updateMatrix();
            const g = m.geometry.clone();
            // Xóa morphAttributes nếu có để tránh mismatch khi merge
            g.morphAttributes = {};
            g.applyMatrix4(m.matrix);
            bakedGeos.push(g);
          }
          const merged = mergeGeometries(bakedGeos, false);
          bakedGeos.forEach((g) => g.dispose());
          if (!merged) continue;

          const mergedMesh = new THREE.Mesh(merged, bucket.mat);
          mergedMesh.castShadow = bucket.castShadow;
          mergedMesh.receiveShadow = bucket.receiveShadow;
          mergedMesh.renderOrder = bucket.renderOrder;
          mergedMesh.matrixAutoUpdate = false;
          mergedMesh.updateMatrix();
          container.add(mergedMesh);

          for (const oldMesh of bucket.meshes) {
            container.remove(oldMesh);
            oldMesh.geometry.dispose();
          }
        } catch {
          bakedGeos.forEach((g) => g.dispose());
        }
      }
    };

    const mergeTargets = new Set<THREE.Object3D>();
    for (const part of this.assemblies) mergeTargets.add(part.pivot);
    for (const [, panel] of this.panelEntries) mergeTargets.add(panel.pivot);
    for (const wheel of this.wheels) {
      mergeTargets.add(wheel.steerPivot);
      mergeTargets.add(wheel.spinPivot);
    }
    if (this.steering) mergeTargets.add(this.steering.pivot);
    for (const target of mergeTargets) {
      mergeStaticSiblings(target);
    }

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.matrixAutoUpdate = false;
      obj.updateMatrix();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat && mat.transparent && mat.side === THREE.DoubleSide) {
          mat.forceSinglePass = true;
        }
      }
    });

    root.updateMatrixWorld(true);
  }

  private buildDynamicLights(root: THREE.Group, box: THREE.Box3, center: THREE.Vector3, size: THREE.Vector3) {
    const f = this.frontDirZ;
    const g = createWorldPivot(root, 'Camry_DynamicLights', new THREE.Vector3(0, 0, 0));
    const frontZ = center.z + f * size.z * 0.47;
    const rearZ = center.z - f * size.z * 0.48;
    const lampX = size.x * 0.34;
    const headY = box.min.y + size.y * 0.49;
    const tailY = box.min.y + size.y * 0.54;

    const makeSpot = (x: number) => {
      const s = new THREE.SpotLight(0xf0f6ff, 0, 14, Math.PI * 0.24, 0.78, 1.6);
      s.position.set(x, headY, frontZ + f * 0.08);
      s.target.position.set(x * 1.1, 0.02, frontZ + f * 6.8);
      g.add(s, s.target);
      return s;
    };
    this.spotL = makeSpot(lampX);
    this.spotR = makeSpot(-lampX);

    const coneGeo = new THREE.ConeGeometry(1.05, 4.8, 32, 1, true);
    coneGeo.translate(0, -2.4, 0);
    coneGeo.rotateX(f > 0 ? -Math.PI / 2 + 0.085 : Math.PI / 2 - 0.085);

    this.beamMat = new THREE.ShaderMaterial({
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
          gl_FragColor = vec4(uColor, edge * lenFade * uOpacity);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.beamL = new THREE.Mesh(coneGeo, this.beamMat);
    this.beamL.position.set(lampX, headY, frontZ + f * 0.04);
    this.beamL.visible = false;
    this.beamR = new THREE.Mesh(coneGeo, this.beamMat);
    this.beamR.position.set(-lampX, headY, frontZ + f * 0.04);
    this.beamR.visible = false;
    g.add(this.beamL, this.beamR);

    this.tailGlowL = new THREE.PointLight(0xff1424, 0, 3.6, 2);
    this.tailGlowL.position.set(lampX, tailY - 0.12, rearZ - f * 0.25);
    this.tailGlowR = new THREE.PointLight(0xff1424, 0, 3.6, 2);
    this.tailGlowR.position.set(-lampX, tailY - 0.12, rearZ - f * 0.25);
    g.add(this.tailGlowL, this.tailGlowR);
  }

  /**
   * 6-CHAPTER CONTINUOUS CINEMATIC ORBIT:
   *  - 0.00 (-68°): Floating Blueprint & Slow Idle Pendulum Sway (Emotional Red + 4 slowly spinning wheels!)
   *  - 0.19 (-46°): Orbital Descent Begins (Wave 1-2)
   *  - 0.37 (  0°): Iconic Dead-Front Symmetrical Wing View!
   *  - 0.51 (+34°): Front-Left 3/4 — 4 Upright Wheels Slide In LAST + LED Ignition!
   *  - 0.65 (-24°): ELEVATED FRONT-RIGHT CRANE CLOSE-UP INTO OPEN ENGINE BAY (matches favorite 00:03-00:04!)
   *  - 0.79 (+134°): ELEVATED REAR-LEFT 3/4 CRANE SHOT INTO OPEN CABIN & DOORS (matches favorite 00:06-00:08!)
   *  - 0.94 (+48°): Bright Mist Showroom Finale (100% flush shut, centered in front of MEKONG AUTO!)
   */
  private buildPolarOrbitTrack(s: THREE.Vector3) {
    const baseR = Math.max(s.z * 1.42, 6.9);
    this.polarKeys = [
      { p: 0.00, thetaDeg: -68, radius: baseR * 1.60, elevY: s.y * 2.04, screenShift: -2.42, targetY: s.y * 1.04, fov: 36.0 },
      { p: 0.19, thetaDeg: -46, radius: baseR * 1.48, elevY: s.y * 1.80, screenShift: -2.10, targetY: s.y * 0.90, fov: 35.5 },
      { p: 0.37, thetaDeg:   0, radius: baseR * 1.36, elevY: s.y * 1.42, screenShift: -0.95, targetY: s.y * 0.68, fov: 34.5 },
      { p: 0.51, thetaDeg:  32, radius: baseR * 1.18, elevY: s.y * 1.02, screenShift: -1.32, targetY: s.y * 0.48, fov: 33.5 },
      { p: 0.65, thetaDeg:  24, radius: baseR * 1.06, elevY: s.y * 1.62, screenShift:  0.94, targetY: s.y * 0.50, fov: 32.5 },
      { p: 0.79, thetaDeg: 128, radius: baseR * 1.28, elevY: s.y * 1.36, screenShift: -2.05, targetY: s.y * 0.56, fov: 34.5 },
      { p: 0.94, thetaDeg:  48, radius: baseR * 1.08, elevY: s.y * 0.88, screenShift:  0.00, targetY: s.y * 0.16, fov: 35.5 },
    ];
  }

  private samplePolarKey(p: number): PolarCamKey {
    const keys = this.polarKeys;
    const n = keys.length;
    if (p <= keys[0].p) return keys[0];
    if (p >= keys[n - 1].p) return keys[n - 1];

    let i = 0;
    while (i < n - 2 && p > keys[i + 1].p) i++;

    const a = keys[i];
    const b = keys[i + 1];
    const rawT = THREE.MathUtils.clamp((p - a.p) / Math.max(1e-5, b.p - a.p), 0, 1);
    const t = rawT * rawT * (3 - 2 * rawT);

    this.sampledKey.p = p;
    this.sampledKey.thetaDeg = THREE.MathUtils.lerp(a.thetaDeg, b.thetaDeg, t);
    this.sampledKey.radius = THREE.MathUtils.lerp(a.radius, b.radius, t);
    this.sampledKey.elevY = THREE.MathUtils.lerp(a.elevY, b.elevY, t);
    this.sampledKey.screenShift = THREE.MathUtils.lerp(a.screenShift, b.screenShift, t);
    this.sampledKey.targetY = THREE.MathUtils.lerp(a.targetY, b.targetY, t);
    this.sampledKey.fov = THREE.MathUtils.lerp(a.fov, b.fov, t);
    return this.sampledKey;
  }

  public setScrollProgress(p: number) {
    if (this.freeOrbit) return;
    this.targetScroll = THREE.MathUtils.clamp(p, 0, 1);
  }

  public setPointerNormalized(nx: number, ny: number) {
    this.pointerX = THREE.MathUtils.clamp(nx, -1, 1);
    this.pointerY = THREE.MathUtils.clamp(ny, -1, 1);
  }

  private computeAvgExplode(): number {
    if (this.assemblies.length === 0) return 0;
    let sum = 0;
    for (const part of this.assemblies) sum += part.currentT;
    return THREE.MathUtils.clamp(sum / this.assemblies.length, 0, 1);
  }

  private getOrbitDistScale(): number {
    const aspect = this.camera.aspect;
    if (aspect < 0.85) return 1.72;
    if (aspect < 1.05) return 1.32;
    if (aspect < 1.32) return 1.12;
    return 1.0;
  }

  private applyOrbitBounds(avgExplode: number) {
    const distScale = this.getOrbitDistScale();
    this.controls.minDistance = THREE.MathUtils.lerp(
      Math.max(this.modelSize.z * 0.66, 3.2),
      Math.max(this.modelSize.z * 0.88, 4.4),
      avgExplode,
    );
    this.controls.maxDistance =
      THREE.MathUtils.lerp(
        Math.max(this.modelSize.z * 2.75, 13.5),
        Math.max(this.modelSize.z * 3.55, 17.5),
        avgExplode,
      ) * Math.max(1, distScale * 0.92);
    this.controls.maxPolarAngle = THREE.MathUtils.lerp(Math.PI * 0.485, Math.PI * 0.56, avgExplode);
  }

  private configureFreeOrbitFraming(useDefaultAngle: boolean, targetExplode?: number) {
    const avgExplode = targetExplode ?? this.computeAvgExplode();
    const distScale = this.getOrbitDistScale();
    const baseR = Math.max(this.modelSize.z * 1.42, 6.9);

    const targetY = THREE.MathUtils.lerp(this.modelSize.y * 0.46, this.modelSize.y * 1.02, avgExplode);
    this.orbitIntroTarget.set(0, targetY, 0);

    let dirX = 0.62;
    let dirZ = 0.78 * this.frontDirZ;
    if (!useDefaultAngle) {
      const dx = this.camera.position.x - this.controls.target.x;
      const dz = this.camera.position.z - this.controls.target.z;
      const horizLen = Math.hypot(dx, dz);
      if (horizLen > 0.05) {
        dirX = dx / horizLen;
        dirZ = dz / horizLen;
      }
    }

    const idealRadius = baseR * THREE.MathUtils.lerp(1.06, 1.66, avgExplode) * distScale;
    const idealElevY = THREE.MathUtils.lerp(this.modelSize.y * 0.98, this.modelSize.y * 2.02, avgExplode);
    this.orbitIntroPos.set(dirX * idealRadius, idealElevY, dirZ * idealRadius);

    this.applyOrbitBounds(avgExplode);
    this.orbitZoomTarget = null;
    this.orbitTargetYGoal = null;

    if (this.reducedMotion) {
      this.camera.position.copy(this.orbitIntroPos);
      this.controls.target.copy(this.orbitIntroTarget);
      this.orbitIntroActive = false;
      this.controls.update(0);
    } else {
      this.orbitIntroActive = true;
    }
  }

  public setFreeOrbit(enabled: boolean): 'exploded' | 'assembled' {
    this.freeOrbit = enabled;
    this.controls.enabled = enabled;
    this.controls.enableZoom = enabled;
    if (enabled) {
      // Freeze scroll progress right where user entered 360° so lighting/doors never flicker mid-orbit
      this.targetScroll = this.smoothScroll;
      this.orbitExplodeCurrent = Math.min(this.smoothScroll, 0.57);
      const isExploded = this.computeAvgExplode() >= 0.25;
      this.orbitExplodeTarget = isExploded ? 0.0 : 0.57;
      this.configureFreeOrbitFraming(false, isExploded ? 1 : 0);
      return isExploded ? 'exploded' : 'assembled';
    } else {
      this.orbitIntroActive = false;
      this.orbitZoomTarget = null;
      this.orbitTargetYGoal = null;
      return 'assembled';
    }
  }

  public setFreeOrbitAssembly(mode: 'exploded' | 'assembled') {
    if (!this.freeOrbit) return;
    const wantExploded = mode === 'exploded';
    this.orbitExplodeTarget = wantExploded ? 0.0 : 0.57;
    const expectedExplode = wantExploded ? 1 : 0;
    this.applyOrbitBounds(expectedExplode);
    // Smoothly adjust vertical target & comfortable zoom radius while preserving user's orbit angle
    this.orbitTargetYGoal = THREE.MathUtils.lerp(
      this.modelSize.y * 0.46,
      this.modelSize.y * 1.02,
      expectedExplode,
    );
    const distScale = this.getOrbitDistScale();
    const baseR = Math.max(this.modelSize.z * 1.42, 6.9);
    this.orbitZoomTarget = baseR * THREE.MathUtils.lerp(1.06, 1.66, expectedExplode) * distScale;
    this.orbitIntroActive = false;
  }

  public resetFreeOrbitView() {
    if (!this.freeOrbit) return;
    const targetExplode = this.orbitExplodeTarget < 0.25 ? 1 : 0;
    this.configureFreeOrbitFraming(true, targetExplode);
  }

  public setCanvasInteractive(interactive: boolean) {
    this.canvas.className = interactive
      ? 'block size-full pointer-events-auto touch-none cursor-grab active:cursor-grabbing'
      : 'block size-full pointer-events-none';
  }

  public getActivePaint(): CamryPaintPreset {
    return this.activePaint;
  }

  /** Pause WebGL render loop completely when user scrolls past Hero -> 0% GPU on lower page sections! */
  public setPaused(paused: boolean) {
    if (this.paused === paused || this.disposed) return;
    this.paused = paused;
    if (!this.attached) return;
    if (paused) {
      this.renderer.setAnimationLoop(null);
      this.timer.disconnect();
    } else {
      this.timer.connect(document);
      if (this.modelLoaded) {
        this.renderer.setAnimationLoop(this.animate);
      }
    }
  }

  public attachTo(host: HTMLElement, reducedMotion: boolean, initialScroll: number) {
    if (this.disposed) return;
    this.reducedMotion = reducedMotion;
    this.host = host;
    this.attached = true;
    this.paused = false;
    this.freeOrbit = false;
    this.controls.enabled = false;
    this.controls.enableZoom = false;
    this.orbitIntroActive = false;
    this.orbitZoomTarget = null;
    this.orbitTargetYGoal = null;

    this.canvas.setAttribute('aria-label', 'Mô hình xe trưng bày 3D Mekong Auto');
    this.setCanvasInteractive(false);
    if (this.canvas.parentElement !== host) {
      host.appendChild(this.canvas);
    }

    this.timer.connect(document);
    this.targetScroll = THREE.MathUtils.clamp(initialScroll, 0, 1);
    this.smoothScroll = this.targetScroll;
    this.orbitExplodeCurrent = this.targetScroll;
    this.orbitExplodeTarget = this.targetScroll;
    this.shadowWarmed = false;
    this.lastShadowTs = -1;
    this.resize();

    if (this.modelLoaded) {
      // Zero-lag synchronous frame render on returning to HomePage!
      const p = this.smoothScroll;
      const avgExplode = this.applyStaggeredExplode(p, this.timer.getElapsed());
      const nightT = smoothstep(0.54, 0.60, p) * (1 - smoothstep(0.84, 0.92, p));
      this.applyThreeActLighting(1 - nightT, avgExplode);
      this.applyOrbitalCamera(p, this.timer.getElapsed(), 1);
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.render(this.scene, this.camera);
      this.shadowWarmed = true;
      this.lastShadowExplode = avgExplode;
      this.lastShadowScroll = p;
      this.lastShadowTs = 0;
      markHeroSceneRendered();
    }

    this.renderer.setAnimationLoop(this.animate);
  }

  public isContextLost(): boolean {
    if (this.disposed) return true;
    try {
      return this.renderer.getContext().isContextLost();
    } catch {
      return true;
    }
  }

  public detach() {
    if (!this.attached) return;
    this.attached = false;
    this.freeOrbit = false;
    this.controls.enabled = false;
    this.controls.enableZoom = false;
    this.orbitIntroActive = false;
    this.orbitZoomTarget = null;
    this.orbitTargetYGoal = null;
    // Pause loop completely -> 0% CPU/GPU while browsing other routes, while keeping canvas DOM-connected
    // inside a hidden parking host so Chromium never evicts the warm WebGL context!
    this.renderer.setAnimationLoop(null);
    this.timer.disconnect();
    parkCanvasOffscreen(this.canvas);
    this.host = null;
  }

  public applyPaint(preset: CamryPaintPreset) {
    this.activePaint = preset;
    const col = new THREE.Color(preset.hex);
    for (const m of this.paintMats) {
      m.color.copy(col);
      m.metalness = preset.metalness;
      m.roughness = preset.roughness;
      if ('clearcoat' in m) {
        (m as THREE.MeshPhysicalMaterial).clearcoat = preset.clearcoat;
        (m as THREE.MeshPhysicalMaterial).clearcoatRoughness = 0.018;
      }
      m.needsUpdate = true;
    }
  }

  public resize() {
    const rect = this.host ? this.host.getBoundingClientRect() : null;
    const w = Math.max(1, Math.floor(rect?.width || window.innerWidth));
    const h = Math.max(1, Math.floor(rect?.height || window.innerHeight));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.modelLoaded && !this.freeOrbit) {
      const elapsed =
        this.sceneStartElapsed === null ? 0 : Math.max(0, this.timer.getElapsed() - this.sceneStartElapsed);
      this.applyOrbitalCamera(this.smoothScroll, elapsed, 1);
    }
  }

  public dispose() {
    this.disposed = true;
    this.attached = false;
    this.renderer.setAnimationLoop(null);
    this.timer.disconnect();
    this.canvas.removeEventListener('wheel', this.onCanvasWheel, { capture: true });
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.controls.removeEventListener('start', this.onOrbitStart);
    this.controls.dispose();
    if (this.canvas.parentElement) {
      this.canvas.parentElement.removeChild(this.canvas);
    }
    this.host = null;
    this.studioEnvTex?.dispose();
    this.beamMat?.dispose();
    this.scene.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry?.dispose();
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const mt of mats) {
          if (!mt) continue;
          Object.values(mt).forEach((val) => {
            if (val && typeof val === 'object' && 'isTexture' in val) {
              (val as THREE.Texture).dispose();
            }
          });
          mt.dispose();
        }
      }
    });
    this.renderer.dispose();
  }

  private applyStaggeredExplode(scrollP: number, elapsed: number): number {
    if (this.assemblies.length === 0) return 0;

    // Thu gọn biên độ phân rã nhẹ trên màn hình dọc Mobile (< 0.85) để không cắt chi tiết 2 bên mép
    const explodeScale = this.camera.aspect < 0.72 ? 0.64 : this.camera.aspect < 0.85 ? 0.78 : 1.0;
    let sumT = 0;

    for (const part of this.assemblies) {
      const u = this.reducedMotion ? 0 : 1 - smoothstep(part.startP, part.endP, scrollP);
      part.currentT = u;
      sumT += u;

      const posEase = u * u * (3 - 2 * u);
      const swoopY = Math.sin(u * Math.PI) * part.arcLift * explodeScale;
      const rotEase = Math.pow(u, 1.4);
      const floatWeight = this.reducedMotion ? 0 : Math.pow(u, 1.15);

      part.pivot.position.copy(part.basePos).addScaledVector(part.offset, posEase * explodeScale);
      part.pivot.position.y += swoopY;

      if (floatWeight > 0.004) {
        const w1 = elapsed * part.freq + part.phase;
        const w2 = elapsed * part.freq * 0.72 + part.phase * 1.3;
        part.pivot.position.y += Math.sin(w1) * part.ampY * floatWeight;
        part.pivot.position.x += Math.cos(w2) * part.ampY * 0.24 * floatWeight;

        const rockX = Math.sin(w1 * 0.85) * part.tiltAmpRad * floatWeight;
        const rockZ = Math.cos(w2 * 0.88) * part.tiltAmpRad * floatWeight;
        part.pivot.rotation.set(
          part.tiltRad.x * rotEase + rockX,
          part.tiltRad.y * rotEase,
          part.tiltRad.z * rotEase + rockZ,
        );
      } else {
        part.pivot.rotation.set(
          part.tiltRad.x * rotEase,
          part.tiltRad.y * rotEase,
          part.tiltRad.z * rotEase,
        );
      }
    }

    return sumT / this.assemblies.length;
  }

  private applyOrbitalCamera(p: number, elapsed: number, dt: number) {
    if (this.polarKeys.length === 0 || this.freeOrbit) return;

    const k = this.samplePolarKey(p);
    const f = this.frontDirZ;
    const aspect = this.camera.aspect;
    const isPortrait = aspect < 0.85;
    const isNarrow = aspect < 1.05;

    // Slow pendulum yaw sway while exploded at top of page (matching Configurix 00:00..00:07!)
    const idleWeight = this.reducedMotion ? 0 : 1 - smoothstep(0.03, 0.22, p);
    const idleSwayDeg = Math.sin(elapsed * 0.68) * 10.5 * idleWeight;
    const idleBreathY = Math.sin(elapsed * 0.85) * 0.13 * idleWeight;

    if (!this.reducedMotion) {
      this.smoothPointerX = THREE.MathUtils.damp(this.smoothPointerX, this.pointerX, 3.6, dt);
      this.smoothPointerY = THREE.MathUtils.damp(this.smoothPointerY, this.pointerY, 3.6, dt);
    }

    const thetaRad = THREE.MathUtils.degToRad(k.thetaDeg + idleSwayDeg + this.smoothPointerX * 3.6);
    const distScale =
      aspect < 0.65 ? 2.12 : isPortrait ? 1.88 : isNarrow ? 1.32 : aspect < 1.32 ? 1.12 : 1.0;
    const radius = k.radius * distScale;

    this.tmpRight.set(f * Math.cos(thetaRad), 0, -Math.sin(thetaRad));

    const effectiveShift = isPortrait ? 0 : isNarrow ? k.screenShift * 0.22 : k.screenShift;
    this.tmpTgt.set(
      this.tmpRight.x * effectiveShift,
      k.targetY + (isPortrait ? 0.68 : isNarrow ? 0.22 : 0),
      this.tmpRight.z * effectiveShift,
    );

    this.tmpPos.set(
      this.tmpTgt.x + Math.sin(thetaRad) * radius,
      k.elevY + idleBreathY + this.smoothPointerY * 0.14,
      this.tmpTgt.z + f * Math.cos(thetaRad) * radius,
    );

    const camLambda = dt >= 0.9 ? 100 : 8.0;
    this.camera.position.lerp(this.tmpPos, 1 - Math.exp(-camLambda * dt));
    this.controls.target.lerp(this.tmpTgt, 1 - Math.exp(-camLambda * dt));

    const targetFov = isPortrait ? 43 : k.fov;
    if (Math.abs(this.camera.fov - targetFov) > 0.04) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5.5, dt);
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(this.controls.target);
  }

  /**
   * 3-ACT LIGHTING INTERPOLATION (daylightT: 1 = Bright Sky / Bright Mist, 0 = Dramatic Obsidian Night):
   * - Act 1 (0.00..0.48): Luminous Mekong Cobalt-Sky Daylight -> crisp bright visibility on all 20 parts!
   * - Act 2 (0.50..0.84): Eclipse into Deep Obsidian Night right as 4 wheels lock & LED headlights ignite!
   * - Act 3 (0.85..1.00): Return to Bright Mist Showroom Finale!
   */
  private applyThreeActLighting(daylightT: number, avgExplode: number) {
    this.shadowMat.opacity = THREE.MathUtils.lerp(0.32, 0.24, daylightT) * (1 - avgExplode * 0.35);
    this.ringMat.color.lerpColors(this.darkRingCol, this.lightRingCol, daylightT);
    this.ringMat.opacity = THREE.MathUtils.lerp(0.24, 0.14, daylightT);

    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.lerp(
      0.34,
      0.64,
      1 - avgExplode * 0.72,
    );

    this.keyLight.color.lerpColors(this.darkKeyCol, this.lightKeyCol, daylightT);
    this.keyLight.intensity = THREE.MathUtils.lerp(2.85, 2.52, daylightT);
    this.fillLight.color.lerpColors(this.darkFillCol, this.lightFillCol, daylightT);
    this.fillLight.intensity = THREE.MathUtils.lerp(1.15, 1.32, daylightT);
    this.rimLight.intensity = THREE.MathUtils.lerp(1.75, 1.12, daylightT);
    this.hemiLight.color.lerpColors(this.darkHemiSky, this.lightHemiSky, daylightT);
    this.hemiLight.groundColor.lerpColors(this.darkHemiGnd, this.lightHemiGnd, daylightT);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.56, 1.12, daylightT);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.96, 1.18, daylightT);
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.14, 1.05, daylightT);
  }

  private animate = () => {
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.05);
    const rawElapsed = this.timer.getElapsed();
    if (this.modelLoaded && this.sceneStartElapsed === null) {
      this.sceneStartElapsed = rawElapsed;
    }
    const elapsed = this.sceneStartElapsed === null ? 0 : Math.max(0, rawElapsed - this.sceneStartElapsed);

    const scrollGap = Math.abs(this.targetScroll - this.smoothScroll);
    const scrollRate = scrollGap > 0.22 ? 14.0 : scrollGap > 0.06 ? 10.8 : 8.4;
    this.smoothScroll = this.reducedMotion
      ? this.targetScroll
      : THREE.MathUtils.damp(this.smoothScroll, this.targetScroll, scrollRate, dt);
    const p = this.smoothScroll;

    // Khi nắm thanh trượt kéo nhanh liên tục: bật Dynamic Resolution Scaling (0.85x) & tạm khóa shadow-map
    // để giữ khung hình mượt -> tự động khóa nét lại 100% nguyên bản ngay sau 140ms thả tay!
    if (!this.freeOrbit && !this.reducedMotion && scrollGap > 0.032) {
      this.fastScrubUntil = rawElapsed + 0.14;
      this.needsPostScrubShadow = true;
    }
    const isFastScrub = !this.freeOrbit && !this.reducedMotion && rawElapsed < this.fastScrubUntil;
    if (this.basePixelRatio > 0.9) {
      const targetDpr = isFastScrub ? Math.min(this.basePixelRatio, 0.85) : this.basePixelRatio;
      if (Math.abs(this.currentPixelRatio - targetDpr) > 0.01) {
        this.currentPixelRatio = targetDpr;
        this.renderer.setPixelRatio(targetDpr);
      }
    }

    // 1. 20-Assembly Full-Res 5-Wave Floating Explosion & Wrap-Around Lock-in
    //    In 360° mode, allow toggling Exploded <-> Assembled smoothly without disturbing chapter lighting/doors!
    if (this.freeOrbit) {
      this.orbitExplodeCurrent = this.reducedMotion
        ? this.orbitExplodeTarget
        : THREE.MathUtils.damp(this.orbitExplodeCurrent, this.orbitExplodeTarget, 4.8, dt);
    } else {
      this.orbitExplodeCurrent = p;
    }
    const explodeP = this.freeOrbit ? this.orbitExplodeCurrent : p;
    const avgExplode = this.modelRoot ? this.applyStaggeredExplode(explodeP, elapsed) : 1;

    // 2. Two Distinct Cinematic Showcase Chapters:
    //    - Chapter 3 (0.58..0.71): Hood lifts 46° for dramatic Engine Bay close-up!
    //    - Chapter 4 (0.72..0.85): Driver Doors (FL/RL) + Sunroof glide open for Cabin/VIN sweep!
    //    - Guaranteed 100% shut flush (0.000) before Bright Mist Finale at p >= 0.86!
    const hoodTarget = smoothstep(0.58, 0.63, p) * (1 - smoothstep(0.69, 0.73, p));
    const doorsTarget = smoothstep(0.72, 0.77, p) * (1 - smoothstep(0.82, 0.86, p));
    this.panelTargets.hood = hoodTarget;
    this.panelTargets.doorFL = doorsTarget;
    this.panelTargets.doorRL = doorsTarget * 0.82;
    this.panelTargets.sunroof = doorsTarget;
    this.panelTargets.doorFR = 0;
    this.panelTargets.doorRR = 0;
    this.panelTargets.boot = 0;

    let panelSum = 0;
    for (let i = 0; i < this.panelEntries.length; i++) {
      const [key, panel] = this.panelEntries[i];
      const tgt = this.reducedMotion || this.freeOrbit ? 0 : (this.panelTargets[key] ?? 0);
      panel.current = THREE.MathUtils.damp(panel.current, tgt, 12.0, dt);
      if (Math.abs(panel.current) < 0.001 && tgt === 0) panel.current = 0;
      panelSum += panel.current;
      if (panel.mode === 'slide' && panel.slideVec) {
        panel.pivot.position.copy(panel.basePos).addScaledVector(panel.slideVec, panel.current);
      } else {
        panel.pivot.rotation[panel.axis] = panel.maxAngle * panel.current;
      }
    }

    // Cập nhật shadow map thông minh: tạm đóng băng khi kéo thanh trượt tốc độ cao (tránh vẽ lại 1.25M tam giác),
    // lập tức vẽ lại 1 khung shadow sắc nét ngay khi dừng tay; tối đa ~20Hz lúc cuộn thường, ~6Hz lúc bồng bềnh đứng yên, 0Hz khi lắp kín!
    if (this.modelLoaded && this.renderer.shadowMap.enabled) {
      if (!isFastScrub) {
        const sinceShadow = this.lastShadowTs < 0 ? Infinity : elapsed - this.lastShadowTs;
        const geomChanging =
          Math.abs(avgExplode - this.lastShadowExplode) > 0.0025 ||
          Math.abs(panelSum - this.lastShadowPanels) > 0.0025 ||
          Math.abs(p - this.lastShadowScroll) > 0.0025;
        if (
          !this.shadowWarmed ||
          this.needsPostScrubShadow ||
          (geomChanging && sinceShadow >= 0.05) ||
          (avgExplode > 0.04 && sinceShadow >= 0.16)
        ) {
          this.renderer.shadowMap.needsUpdate = true;
          this.shadowWarmed = true;
          this.needsPostScrubShadow = false;
          this.lastShadowExplode = avgExplode;
          this.lastShadowPanels = panelSum;
          this.lastShadowScroll = p;
          this.lastShadowTs = elapsed;
        }
      }
    }

    // 3. Concentric Wheel Slow Continuous Floating Spin -> Smooth Scroll Roll & Steering Sync
    const lockedFactor = 1 - smoothstep(0.01, 0.22, avgExplode);
    const steerDeg = Math.sin(p * Math.PI * 2.2) * 12 * lockedFactor * (1 - smoothstep(0.86, 0.93, p));
    const steerRad = THREE.MathUtils.degToRad(this.reducedMotion ? 0 : steerDeg);
    if (!this.reducedMotion && this.modelLoaded) {
      // Smooth monotonic forward rotation (~39°/sec) while floating — starts cleanly at 0° on Frame 1!
      this.idleWheelSpin += dt * 0.68 * (1 - lockedFactor);
    }
    const wheelSpinAngle = this.reducedMotion ? 0 : this.idleWheelSpin + p * 4.2 * lockedFactor;
    for (const w of this.wheels) {
      if (w.isFront) w.steerPivot.rotation.y = steerRad * this.frontDirZ;
      w.spinPivot.rotation.x = wheelSpinAngle * this.frontDirZ;
    }
    if (this.steering) {
      this.tmpSteerQuat.setFromAxisAngle(this.steering.axis, -steerRad * 7.5 * this.frontDirZ);
      this.steering.pivot.quaternion.copy(this.steering.baseQuat).multiply(this.tmpSteerQuat);
    }

    // 4. 3-Act Atmosphere Lighting: Bright Sky (0..0.55) -> Obsidian Night Eclipse (0.56..0.84) -> Bright Mist (0.85..1.00)
    const nightT = smoothstep(0.54, 0.60, p) * (1 - smoothstep(0.84, 0.92, p));
    const daylightT = 1 - nightT;
    this.applyThreeActLighting(daylightT, avgExplode);

    // 5. LED Headlight Ignition + Engine Inspection Light Right As Night Eclipse Hits!
    const headTarget = smoothstep(0.54, 0.60, p) * (1 - smoothstep(0.84, 0.92, p) * 0.65);
    this.headLevelCurrent = THREE.MathUtils.damp(this.headLevelCurrent, headTarget, 7.2, dt);

    for (const item of this.headLights) {
      item.mat.emissive.copy(item.emissive);
      item.mat.emissiveIntensity = 0.30 + this.headLevelCurrent * 3.8;
    }
    for (const item of this.tailLights) {
      item.mat.emissive.copy(item.emissive);
      item.mat.emissiveIntensity = 0.25 + this.headLevelCurrent * 2.0;
    }
    for (const item of this.cabinLights) {
      item.mat.emissive.copy(item.emissive);
      item.mat.emissiveIntensity = Math.max(0.95, item.origIntensity) + doorsTarget * 1.1;
    }
    this.cabinLight.intensity = 1.65 + doorsTarget * 2.45;
    this.engineLight.intensity = hoodTarget * 2.85;

    if (this.spotL && this.spotR && this.beamMat && this.beamL && this.beamR) {
      const spotInt = this.headLevelCurrent * 104 * nightT;
      this.spotL.intensity = spotInt;
      this.spotR.intensity = spotInt;
      const beamOp = this.headLevelCurrent * 0.40 * nightT * lockedFactor;
      this.beamMat.uniforms.uOpacity.value = beamOp;
      this.beamL.visible = beamOp > 0.012;
      this.beamR.visible = beamOp > 0.012;
    }
    if (this.tailGlowL && this.tailGlowR) {
      const tp = this.headLevelCurrent * 2.0 * nightT;
      this.tailGlowL.intensity = tp;
      this.tailGlowR.intensity = tp;
    }

    if (this.freeOrbit) {
      this.applyOrbitBounds(avgExplode);
      if (this.orbitIntroActive) {
        const alpha = 1 - Math.exp(-7.5 * dt);
        this.camera.position.lerp(this.orbitIntroPos, alpha);
        this.controls.target.lerp(this.orbitIntroTarget, alpha);
        const targetFov = this.camera.aspect < 0.85 ? 43 : 36;
        if (Math.abs(this.camera.fov - targetFov) > 0.04) {
          this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6.5, dt);
          this.camera.updateProjectionMatrix();
        }
        this.camera.lookAt(this.controls.target);
        if (
          this.camera.position.distanceTo(this.orbitIntroPos) < 0.02 &&
          this.controls.target.distanceTo(this.orbitIntroTarget) < 0.02
        ) {
          this.camera.position.copy(this.orbitIntroPos);
          this.controls.target.copy(this.orbitIntroTarget);
          this.orbitIntroActive = false;
          this.controls.update(0);
        }
      } else {
        if (this.orbitTargetYGoal !== null) {
          this.controls.target.y = THREE.MathUtils.damp(
            this.controls.target.y,
            this.orbitTargetYGoal,
            5.5,
            dt,
          );
          if (Math.abs(this.controls.target.y - this.orbitTargetYGoal) < 0.005) {
            this.controls.target.y = this.orbitTargetYGoal;
            this.orbitTargetYGoal = null;
          }
        }

        this.controls.update(dt);

        if (this.orbitZoomTarget !== null) {
          const minD = this.controls.minDistance || 3.2;
          const maxD = this.controls.maxDistance || 16.5;
          const clampedGoal = THREE.MathUtils.clamp(this.orbitZoomTarget, minD, maxD);
          this.tmpOffset.copy(this.camera.position).sub(this.controls.target);
          const curDist = this.tmpOffset.length();
          if (curDist > 1e-4) {
            const nextDist = THREE.MathUtils.damp(curDist, clampedGoal, 11.0, dt);
            this.tmpOffset.setLength(nextDist);
            this.camera.position.copy(this.controls.target).add(this.tmpOffset);
            this.camera.lookAt(this.controls.target);
            if (Math.abs(nextDist - clampedGoal) < 0.003) {
              this.orbitZoomTarget = null;
            }
          }
        }
      }
    } else {
      this.applyOrbitalCamera(p, elapsed, dt);
    }

    this.renderer.render(this.scene, this.camera);
  };
}

// ============================================================================
// 5. PERSISTENT WARM WEBGL STAGE POOL (0ms Return to HomePage, 0% Idle GPU!)
// ============================================================================
let sharedHeroController: CamryHeroController | null = null;
let heroParkHost: HTMLDivElement | null = null;

function parkCanvasOffscreen(canvas: HTMLCanvasElement) {
  if (typeof document === 'undefined') return;
  if (!heroParkHost || !heroParkHost.isConnected) {
    document.getElementById('mekong-hero-webgl-park')?.remove();
    heroParkHost = document.createElement('div');
    heroParkHost.id = 'mekong-hero-webgl-park';
    heroParkHost.setAttribute('aria-hidden', 'true');
    heroParkHost.style.cssText =
      'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none;overflow:hidden;contain:strict;';
    document.body.appendChild(heroParkHost);
  }
  if (canvas.parentElement !== heroParkHost) {
    heroParkHost.appendChild(canvas);
  }
}

function invalidateSharedHeroController(instance: CamryHeroController) {
  if (sharedHeroController === instance) {
    sharedHeroController = null;
  }
  if (heroParkHost && heroParkHost.childElementCount === 0) {
    heroParkHost.remove();
    heroParkHost = null;
  }
}

/**
 * Khởi tạo, tải GLB, dựng rig 20 cụm và biên dịch sẵn WebGL shaders cho xe 3D trang chủ
 * ngay trong lúc SitePreloader chạy — kể cả khi người dùng tải lại trang từ route con
 * (VD: /customer/vehicles/vios). Nếu thiết bị không hỗ trợ WebGL sẽ đánh dấu failed ngay
 * để màn loading mở ra tức thì thay vì treo 15 giây.
 */
export function warmCamryHeroController(): void {
  if (typeof window === 'undefined') return;
  if (sharedHeroController && !sharedHeroController.isContextLost()) return;
  if (sharedHeroController) {
    sharedHeroController.dispose();
    sharedHeroController = null;
  }
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const canvas = document.createElement('canvas');
  try {
    sharedHeroController = new CamryHeroController(canvas, reduced);
    parkCanvasOffscreen(canvas);
    sharedHeroController.resize();
  } catch {
    canvas.remove();
    sharedHeroController = null;
    markHeroSceneFailed();
  }
}

export function acquireCamryHeroController(
  host: HTMLElement,
  reducedMotion: boolean,
  initialScroll: number,
): CamryHeroController | null {
  if (sharedHeroController && sharedHeroController.isContextLost()) {
    sharedHeroController.dispose();
    sharedHeroController = null;
  }
  try {
    if (!sharedHeroController) {
      const canvas = document.createElement('canvas');
      sharedHeroController = new CamryHeroController(canvas, reducedMotion);
    }
    sharedHeroController.attachTo(host, reducedMotion, initialScroll);
    return sharedHeroController;
  } catch {
    sharedHeroController = null;
    markHeroSceneFailed();
    return null;
  }
}

export function releaseCamryHeroController(controller: CamryHeroController) {
  if (sharedHeroController === controller) {
    controller.detach();
  } else {
    controller.dispose();
  }
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    if (sharedHeroController) {
      sharedHeroController.dispose();
      sharedHeroController = null;
    }
    heroParkHost?.remove();
    heroParkHost = null;
  });
}
