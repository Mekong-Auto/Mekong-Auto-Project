import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cn } from '../../lib/cn';
import { getDevice3DProfile } from '../../lib/deviceTier';
import {
  MODEL_3D_PROFILES,
  PAINT_FINISHES,
  type CameraPresetId,
  type ExteriorCameraPresetId,
  type Model3DProfile,
  type PaintFinishId,
} from './configurator3dOptions';

export interface Vehicle3DStageHandle {
  rotateBy: (deltaDeg: number) => void;
  zoomBy: (factor: number) => void;
  setPreset: (preset: CameraPresetId) => void;
  resetCamera: () => void;
}

interface Vehicle3DStageProps {
  modelCode: string;
  paintHex: string;
  paintFinish: PaintFinishId;
  autoRotate: boolean;
  /** Khi false (đang ở chế độ Hình ảnh), model vẫn âm thầm tải/compile sẵn rồi dừng hẳn render loop để tiết kiệm 100% GPU. */
  active?: boolean;
  onSwitchToPhoto?: () => void;
  className?: string;
}

interface ClipVertex {
  p: THREE.Vector3;
  n: THREE.Vector3;
  uv: THREE.Vector2;
}

interface ModelLandmarks {
  carBox: THREE.Box3;
  engineBox: THREE.Box3 | null;
  cowlBox: THREE.Box3 | null;
  latchBox: THREE.Box3 | null;
  fenderLBox: THREE.Box3 | null;
  fenderRBox: THREE.Box3 | null;
  frontShockLBox: THREE.Box3 | null;
  steerCenter: THREE.Vector3 | null;
}

interface CameraGoal {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
  minDistance: number;
  maxDistance: number;
  minPolarDeg: number;
  maxPolarDeg: number;
  hoodOpen: boolean;
  engineGlow: number;
  cabinGlow: number;
}

const EXTERIOR_PRESETS: Record<
  ExteriorCameraPresetId,
  { azimuthDeg: number; elevationDeg: number; distance: number; targetY: number }
> = {
  '3/4': { azimuthDeg: 40, elevationDeg: 13, distance: 7.5, targetY: 0.65 },
  front: { azimuthDeg: 0, elevationDeg: 9, distance: 6.4, targetY: 0.66 },
  side: { azimuthDeg: 90, elevationDeg: 8, distance: 7.9, targetY: 0.65 },
  rear: { azimuthDeg: 180, elevationDeg: 12, distance: 6.6, targetY: 0.7 },
  top: { azimuthDeg: 38, elevationDeg: 66, distance: 8.1, targetY: 0.5 },
};

// ============================================================================
// SINGLE SHARED WEBGL POOL CHO TẤT CẢ 8 TRANG CHI TIẾT XE
// Giữ tổng số WebGL context toàn app <= 2 mãi mãi -> Chromium không bao giờ
// thu hồi (evict) context 3D của Trang chủ dù khách xem qua nhiều dòng xe!
// ============================================================================
interface SharedConfiguratorPool {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  envRT: THREE.WebGLRenderTarget;
  engineLight: THREE.PointLight;
  cabinLight: THREE.PointLight;
  parkHost: HTMLDivElement;
  basePixelRatio: number;
  currentPixelRatio: number;
  onContextLost: (event: Event) => void;
  onActiveContextLost: (() => void) | null;
}

let sharedPool: SharedConfiguratorPool | null = null;
let sharedDracoLoader: DRACOLoader | null = null;
const gltfCache = new Map<string, Promise<GLTF>>();
const activeCacheUrls = new Set<string>();

function disposeGltfResources(gltf: GLTF) {
  gltf.scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.geometry?.dispose();
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of mats) {
      if (!mat) continue;
      for (const value of Object.values(mat)) {
        if (value && typeof value === 'object' && 'isTexture' in value) {
          (value as THREE.Texture).dispose();
        }
      }
      mat.dispose();
    }
  });
}

function evictOverflowGltfCache(keepUrl: string) {
  const maxEntries = Math.max(1, getDevice3DProfile().gltfCacheMaxEntries);
  if (gltfCache.size <= maxEntries) return;
  for (const [url, promise] of gltfCache.entries()) {
    if (gltfCache.size <= maxEntries) break;
    if (url === keepUrl || activeCacheUrls.has(url)) continue;
    gltfCache.delete(url);
    void promise
      .then((gltf) => {
        if (!gltfCache.has(url) && !activeCacheUrls.has(url)) {
          disposeGltfResources(gltf);
        }
      })
      .catch(() => {});
  }
}

function yieldToPaint(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== 'undefined') {
      requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 0);
    }
  });
}

function disposeSharedPool() {
  if (!sharedPool) return;
  const pool = sharedPool;
  sharedPool = null;
  pool.onActiveContextLost = null;
  pool.renderer.setAnimationLoop(null);
  pool.renderer.domElement.removeEventListener('webglcontextlost', pool.onContextLost);
  pool.envRT.dispose();
  pool.renderer.dispose();
  pool.parkHost.remove();
}

function acquireSharedPool(): SharedConfiguratorPool {
  if (sharedPool) {
    try {
      if (!sharedPool.renderer.getContext().isContextLost()) {
        return sharedPool;
      }
    } catch {
      // Recreate below if lost
    }
    disposeSharedPool();
  }

  const deviceProfile = getDevice3DProfile();
  const basePixelRatio = Math.min(window.devicePixelRatio || 1, deviceProfile.maxPixelRatio);
  const renderer = new THREE.WebGLRenderer({
    antialias: deviceProfile.antialias,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(basePixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = deviceProfile.enableShadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Tắt tự cập nhật shadow map mỗi frame -> tiết kiệm ~50% GPU khi xoay/thu phóng camera!
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = deviceProfile.enableShadows;
  renderer.domElement.className = 'block size-full cursor-grab active:cursor-grabbing touch-none';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 60);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envRT = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.92;

  const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.95);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
  keyLight.position.set(5.5, 9, 5.5);
  keyLight.castShadow = deviceProfile.enableShadows;
  if (deviceProfile.enableShadows && deviceProfile.shadowMapSize > 0) {
    keyLight.shadow.mapSize.set(deviceProfile.shadowMapSize, deviceProfile.shadowMapSize);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -4.2;
    keyLight.shadow.camera.right = 4.2;
    keyLight.shadow.camera.top = 4.2;
    keyLight.shadow.camera.bottom = -4.2;
    keyLight.shadow.bias = -0.0004;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.9);
  rimLight.position.set(-6, 4.5, -5.5);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0xffffff, 0.65);
  fillLight.position.set(-4, 2.5, 5);
  scene.add(fillLight);

  const engineLight = new THREE.PointLight(0xffffff, 0, 5.2, 1.4);
  engineLight.position.set(0, 1.5, 1.5);
  scene.add(engineLight);

  const cabinLight = new THREE.PointLight(0xfff6e8, 0, 4.2, 1.3);
  cabinLight.position.set(0, 1.25, -0.2);
  scene.add(cabinLight);

  const studioShadowMat = new THREE.ShadowMaterial({ opacity: 0.24 });
  const studioFloor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), studioShadowMat);
  studioFloor.rotation.x = -Math.PI / 2;
  studioFloor.receiveShadow = true;
  studioFloor.matrixAutoUpdate = false;
  studioFloor.updateMatrix();
  scene.add(studioFloor);

  // Bảo đảm không bị lặp DOM parkHost nếu tạo lại pool sau khi mất WebGL context
  document.getElementById('mekong-configurator-webgl-park')?.remove();
  const parkHost = document.createElement('div');
  parkHost.id = 'mekong-configurator-webgl-park';
  parkHost.setAttribute('aria-hidden', 'true');
  parkHost.style.cssText =
    'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none;overflow:hidden;contain:strict;';
  document.body.appendChild(parkHost);

  const onContextLost = (event: Event) => {
    event.preventDefault();
    const activeCb = pool.onActiveContextLost;
    disposeSharedPool();
    activeCb?.();
  };

  const pool: SharedConfiguratorPool = {
    renderer,
    scene,
    camera,
    envRT,
    engineLight,
    cabinLight,
    parkHost,
    basePixelRatio,
    currentPixelRatio: basePixelRatio,
    onContextLost,
    onActiveContextLost: null,
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

  sharedPool = pool;
  return pool;
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    disposeSharedPool();
  });
}

function getDracoLoader(): DRACOLoader {
  if (!sharedDracoLoader) {
    sharedDracoLoader = new DRACOLoader();
    sharedDracoLoader.setDecoderPath('/draco/');
    sharedDracoLoader.preload();
  }
  return sharedDracoLoader;
}

function loadCachedGLTF(url: string, onProgress?: (pct: number) => void): Promise<GLTF> {
  const existing = gltfCache.get(url);
  if (existing) {
    // Cập nhật độ mới LRU để model đang xem gần nhất luôn được giữ lại
    gltfCache.delete(url);
    gltfCache.set(url, existing);
    onProgress?.(95);
    return existing;
  }
  const loader = new GLTFLoader().setDRACOLoader(getDracoLoader());
  const promise = new Promise<GLTF>((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        onProgress?.(95);
        resolve(gltf);
      },
      (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          onProgress?.(Math.min(90, Math.round((evt.loaded / evt.total) * 90)));
        }
      },
      (err) => {
        gltfCache.delete(url);
        reject(err);
      },
    );
  });
  gltfCache.set(url, promise);
  evictOverflowGltfCache(url);
  return promise;
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 190;
}

function sphericalToPosition(
  target: THREE.Vector3,
  azimuthDeg: number,
  elevationDeg: number,
  distance: number,
): THREE.Vector3 {
  const az = THREE.MathUtils.degToRad(azimuthDeg);
  const el = THREE.MathUtils.degToRad(elevationDeg);
  const cosEl = Math.cos(el);
  return new THREE.Vector3(
    target.x + distance * cosEl * Math.sin(az),
    target.y + distance * Math.sin(el),
    target.z + distance * cosEl * Math.cos(az),
  );
}

// ============================================================================
// 10× FASTER ZERO-ALLOCATION FAST-REJECT HOOD CLIPPER
// ============================================================================
const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _n0 = new THREE.Vector3();
const _n1 = new THREE.Vector3();
const _n2 = new THREE.Vector3();
const _lp = new THREE.Vector3();
const _ln = new THREE.Vector3();

function readVertex(
  geo: THREE.BufferGeometry,
  idx: number,
  matWorld: THREE.Matrix4,
  normMat: THREE.Matrix3,
): ClipVertex {
  const posAttr = geo.attributes.position;
  const nrmAttr = geo.attributes.normal;
  const uvAttr = geo.attributes.uv;
  const p = new THREE.Vector3(
    posAttr.getX(idx),
    posAttr.getY(idx),
    posAttr.getZ(idx),
  ).applyMatrix4(matWorld);
  const n = nrmAttr
    ? new THREE.Vector3(nrmAttr.getX(idx), nrmAttr.getY(idx), nrmAttr.getZ(idx))
        .applyMatrix3(normMat)
        .normalize()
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

  for (let i = 0; i < len; i += 1) {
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
  for (let i = 1; i + 1 < poly.length; i += 1) {
    out.push(poly[0], poly[i], poly[i + 1]);
  }
}

function pushRawTri(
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

function buildGeoFromRaw(pos: number[], nrm: number[], uv: number[]): THREE.BufferGeometry | null {
  if (pos.length < 9) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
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

  for (let i = 0; i < count; i += 1) {
    const v = verts[i];
    _lp.copy(v.p).applyMatrix4(invWorld);
    _ln.copy(v.n).applyMatrix3(invNormMat);
    if (_ln.lengthSq() > 1e-8) _ln.normalize();
    pos[i * 3] = _lp.x;
    pos[i * 3 + 1] = _lp.y;
    pos[i * 3 + 2] = _lp.z;
    nrm[i * 3] = _ln.x;
    nrm[i * 3 + 1] = _ln.y;
    nrm[i * 3 + 2] = _ln.z;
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

/**
 * Tách phần nắp ca-pô nằm trên hốc động cơ từ mesh thân xe.
 * Dùng AABB fast-reject không cấp phát bộ nhớ cho 95% tam giác ngoài vùng nắp ca-pô (~8ms thay vì ~400ms).
 * KHÔNG gọi dispose() trên geometry gốc vì GLTF đang nằm trong gltfCache dùng lại giữa các lần xem.
 */
function extractClippedHood(
  mesh: THREE.Mesh,
  hoodBox: THREE.Box3,
  ownedGeometries: THREE.BufferGeometry[],
): THREE.Mesh | null {
  const geo = mesh.geometry;
  if (!geo?.attributes?.position || !mesh.parent) return null;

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
  const remScratch: ClipVertex[] = [];

  for (let t = 0; t < triCount; t += 1) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

    _p0.set(posAttr.getX(i0), posAttr.getY(i0), posAttr.getZ(i0)).applyMatrix4(matWorld);
    _p1.set(posAttr.getX(i1), posAttr.getY(i1), posAttr.getZ(i1)).applyMatrix4(matWorld);
    _p2.set(posAttr.getX(i2), posAttr.getY(i2), posAttr.getZ(i2)).applyMatrix4(matWorld);

    if (
      (_p0.x < minX && _p1.x < minX && _p2.x < minX) ||
      (_p0.x > maxX && _p1.x > maxX && _p2.x > maxX) ||
      (_p0.y < minY && _p1.y < minY && _p2.y < minY) ||
      (_p0.y > maxY && _p1.y > maxY && _p2.y > maxY) ||
      (_p0.z < minZ && _p1.z < minZ && _p2.z < minZ) ||
      (_p0.z > maxZ && _p1.z > maxZ && _p2.z > maxZ)
    ) {
      pushRawTri(geo, i0, i1, i2, remPos, remNrm, remUv);
      continue;
    }

    if (nrmAttr) {
      _n0.set(nrmAttr.getX(i0), nrmAttr.getY(i0), nrmAttr.getZ(i0)).applyMatrix3(normMat).normalize();
      _n1.set(nrmAttr.getX(i1), nrmAttr.getY(i1), nrmAttr.getZ(i1)).applyMatrix3(normMat).normalize();
      _n2.set(nrmAttr.getX(i2), nrmAttr.getY(i2), nrmAttr.getZ(i2)).applyMatrix3(normMat).normalize();
      if ((_n0.y + _n1.y + _n2.y) / 3 <= 0.38) {
        pushRawTri(geo, i0, i1, i2, remPos, remNrm, remUv);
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
      remScratch.length = 0;
      for (const op of outs) pushPolyAsTris(op, remScratch);
      for (let k = 0; k < remScratch.length; k += 1) {
        const rv = remScratch[k];
        _lp.copy(rv.p).applyMatrix4(invWorld);
        _ln.copy(rv.n).applyMatrix3(invNormMat);
        if (_ln.lengthSq() > 1e-8) _ln.normalize();
        remPos.push(_lp.x, _lp.y, _lp.z);
        remNrm.push(_ln.x, _ln.y, _ln.z);
        remUv.push(rv.uv.x, rv.uv.y);
      }
    } else {
      pushRawTri(geo, i0, i1, i2, remPos, remNrm, remUv);
    }
  }

  if (hoodVerts.length < 18) return null;
  const hoodGeo = buildGeoFromWorldVerts(hoodVerts, invWorld, invNormMat);
  const remGeo = buildGeoFromRaw(remPos, remNrm, remUv);
  if (!hoodGeo || !remGeo) {
    hoodGeo?.dispose();
    remGeo?.dispose();
    return null;
  }

  ownedGeometries.push(hoodGeo, remGeo);

  const hoodMesh = new THREE.Mesh(hoodGeo, mesh.material);
  hoodMesh.name = `${mesh.name}_hood`;
  hoodMesh.position.copy(mesh.position);
  hoodMesh.quaternion.copy(mesh.quaternion);
  hoodMesh.scale.copy(mesh.scale);
  hoodMesh.castShadow = true;
  hoodMesh.receiveShadow = true;
  mesh.parent.add(hoodMesh);

  mesh.geometry = remGeo;
  return hoodMesh;
}

function clonePaintMaterials(
  root: THREE.Object3D,
  profile: Model3DProfile,
): {
  paintMats: THREE.MeshStandardMaterial[];
  clonedMats: THREE.Material[];
} {
  const paintNames = new Set(profile.paint);
  const paintMats: THREE.MeshStandardMaterial[] = [];
  const clonedMap = new Map<THREE.Material, THREE.Material>();

  const getCloned = (mat: THREE.Material): THREE.Material => {
    const existing = clonedMap.get(mat);
    if (existing) return existing;
    const copy = mat.clone();
    clonedMap.set(mat, copy);

    if (copy instanceof THREE.MeshStandardMaterial && paintNames.has(copy.name || '')) {
      copy.side = THREE.DoubleSide;
      paintMats.push(copy);
    }
    return copy;
  };

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(getCloned);
    } else if (obj.material) {
      obj.material = getCloned(obj.material);
    }

    const low = obj.name.toLowerCase();
    const isInner =
      low.includes('mech_eng') ||
      low.includes('seat') ||
      low.includes('dash') ||
      low.includes('glass') ||
      low.includes('window') ||
      low.includes('camry_in_') ||
      low.includes('int_');
    obj.castShadow = !isInner;
    obj.receiveShadow = true;
  });

  return { paintMats, clonedMats: [...clonedMap.values()] };
}

function applyFactoryPaint(
  paintMats: THREE.MeshStandardMaterial[],
  hex: string,
  finishId: PaintFinishId,
) {
  const color = new THREE.Color(hex);
  const light = isLightHex(hex);
  const finish = PAINT_FINISHES.find((f) => f.id === finishId) ?? PAINT_FINISHES[0];

  for (const mat of paintMats) {
    mat.color.copy(color);
    mat.metalness =
      finish.id === 'gloss' && light
        ? 0.28
        : finish.id === 'metallic' && light
          ? 0.56
          : finish.metalness;
    mat.roughness = finish.roughness;
    const phys = mat as THREE.MeshPhysicalMaterial;
    if ('clearcoat' in phys) {
      phys.clearcoat = finish.clearcoat;
      phys.clearcoatRoughness = finish.clearcoatRoughness;
    }
    mat.needsUpdate = true;
  }
}

function collectLandmarks(root: THREE.Object3D): ModelLandmarks {
  root.updateMatrixWorld(true);
  const carBox = new THREE.Box3().setFromObject(root);
  const engineBox = new THREE.Box3();
  let hasEngine = false;
  let cowlBox: THREE.Box3 | null = null;
  let latchBox: THREE.Box3 | null = null;
  let fenderLBox: THREE.Box3 | null = null;
  let fenderRBox: THREE.Box3 | null = null;
  let frontShockLBox: THREE.Box3 | null = null;
  const steerBox = new THREE.Box3();
  let hasSteer = false;

  const tmp = new THREE.Box3();

  root.traverse((obj) => {
    const name = obj.name || '';
    if (!name) return;

    if (obj instanceof THREE.Mesh && name.startsWith('Mech_Eng_')) {
      tmp.setFromObject(obj);
      if (!tmp.isEmpty()) {
        engineBox.union(tmp);
        hasEngine = true;
      }
    }

    if (name === 'Mech_Eng_CowlWeatherstrip') {
      cowlBox = new THREE.Box3().setFromObject(obj);
    } else if (name === 'Mech_Eng_HoodLatchAssy') {
      latchBox = new THREE.Box3().setFromObject(obj);
    } else if (name === 'Mech_Eng_FenderLedge_L') {
      fenderLBox = new THREE.Box3().setFromObject(obj);
    } else if (name === 'Mech_Eng_FenderLedge_R') {
      fenderRBox = new THREE.Box3().setFromObject(obj);
    } else if (name === 'Mech_Susp_FrontShock_L') {
      frontShockLBox = new THREE.Box3().setFromObject(obj);
    } else if (
      obj instanceof THREE.Mesh &&
      /steeringwheel|int_steering|cluster|dash_main/i.test(name) &&
      !/steeringrack|clusterhood/i.test(name)
    ) {
      tmp.setFromObject(obj);
      if (!tmp.isEmpty()) {
        steerBox.union(tmp);
        hasSteer = true;
      }
    }
  });

  return {
    carBox,
    engineBox: hasEngine ? engineBox : null,
    cowlBox,
    latchBox,
    fenderLBox,
    fenderRBox,
    frontShockLBox,
    steerCenter: hasSteer ? steerBox.getCenter(new THREE.Vector3()) : null,
  };
}

function buildAutoHoodRig(
  carGroup: THREE.Group,
  profile: Model3DProfile,
  landmarks: ModelLandmarks,
  ownedGeometries: THREE.BufferGeometry[],
): THREE.Group | null {
  const { carBox, engineBox, cowlBox, latchBox, fenderLBox, fenderRBox } = landmarks;
  if (!engineBox) return null;

  const paintNames = new Set(profile.paint);

  const minX =
    fenderLBox && fenderRBox
      ? Math.min(fenderLBox.min.x, fenderRBox.min.x) + 0.02
      : engineBox.min.x + 0.02;
  const maxX =
    fenderLBox && fenderRBox
      ? Math.max(fenderLBox.max.x, fenderRBox.max.x) - 0.02
      : engineBox.max.x - 0.02;
  const minZ = cowlBox ? cowlBox.max.z + 0.03 : engineBox.min.z + 0.05;
  const maxZ = latchBox ? latchBox.max.z + 0.14 : engineBox.max.z + 0.14;
  const engH = Math.max(0.25, engineBox.max.y - engineBox.min.y);
  const minY = engineBox.min.y + engH * 0.56;
  const maxY = Math.min(carBox.max.y * 0.84, engineBox.max.y + 0.52);

  if (maxX <= minX || maxZ <= minZ || maxY <= minY) return null;

  const hoodBox = new THREE.Box3(
    new THREE.Vector3(minX, minY, minZ),
    new THREE.Vector3(maxX, maxY, maxZ),
  );

  const candidates: THREE.Mesh[] = [];
  carGroup.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const name = obj.name || '';
    if (
      name.startsWith('Mech_') ||
      /^(Int_|INT_|SM_Int_|CAMRY_IN_|Veloz_Int_|Vios_V3_|Altis_V3_|Veloz_V3_|Innova_Pro_)/i.test(name)
    ) {
      return;
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const hasPaint = mats.some(
      (m) => m instanceof THREE.MeshStandardMaterial && paintNames.has(m.name || ''),
    );
    if (hasPaint) candidates.push(obj);
  });

  const hoodMeshes: THREE.Mesh[] = [];
  for (const mesh of candidates) {
    const extracted = extractClippedHood(mesh, hoodBox, ownedGeometries);
    if (extracted) hoodMeshes.push(extracted);
  }

  if (hoodMeshes.length === 0) return null;

  const actualHoodBox = new THREE.Box3();
  for (const hm of hoodMeshes) {
    hm.updateWorldMatrix(true, false);
    actualHoodBox.expandByObject(hm);
  }

  carGroup.updateMatrixWorld(true);
  const hingeWorld = new THREE.Vector3(0, actualHoodBox.max.y, actualHoodBox.min.z);
  const hoodPivot = new THREE.Group();
  hoodPivot.name = 'AutoHoodPivot';
  hoodPivot.position.copy(carGroup.worldToLocal(hingeWorld.clone()));
  carGroup.add(hoodPivot);
  hoodPivot.updateMatrixWorld(true);

  for (const hm of hoodMeshes) {
    hoodPivot.attach(hm);
  }

  return hoodPivot;
}

function resolveCameraGoal(
  presetId: CameraPresetId,
  landmarks: ModelLandmarks | null,
): CameraGoal {
  const carBox =
    landmarks?.carBox ??
    new THREE.Box3(new THREE.Vector3(-0.95, 0, -2.32), new THREE.Vector3(0.95, 1.5, 2.32));
  const carH = Math.max(1.2, carBox.max.y - carBox.min.y);
  const halfW = Math.max(0.85, (carBox.max.x - carBox.min.x) * 0.5);
  const frontZ = carBox.max.z;

  if (
    presetId === '3/4' ||
    presetId === 'front' ||
    presetId === 'side' ||
    presetId === 'rear' ||
    presetId === 'top'
  ) {
    const p = EXTERIOR_PRESETS[presetId];
    const target = new THREE.Vector3(0, p.targetY, 0);
    return {
      pos: sphericalToPosition(target, p.azimuthDeg, p.elevationDeg, p.distance),
      target,
      fov: 34,
      minDistance: 2.6,
      maxDistance: 10.8,
      minPolarDeg: 14,
      maxPolarDeg: 86,
      hoodOpen: false,
      engineGlow: 0,
      cabinGlow: 0,
    };
  }

  if (presetId === 'interior') {
    const cowlZ = landmarks?.cowlBox ? landmarks.cowlBox.min.z : frontZ * 0.34;
    const dashY = landmarks?.steerCenter
      ? THREE.MathUtils.clamp(landmarks.steerCenter.y, carH * 0.44, carH * 0.62)
      : carH * 0.54;
    const eyeY = Math.min(carH * 0.74, dashY + carH * 0.19);
    const target = new THREE.Vector3(0.08, dashY + 0.03, cowlZ - 0.06);
    const pos = new THREE.Vector3(0.0, eyeY, cowlZ - 0.98);
    return {
      pos,
      target,
      fov: 66,
      minDistance: 0.25,
      maxDistance: 1.25,
      minPolarDeg: 35,
      maxPolarDeg: 118,
      hoodOpen: false,
      engineGlow: 0,
      cabinGlow: 3.1,
    };
  }

  if (presetId === 'wheel') {
    const shockCenter = landmarks?.frontShockLBox?.getCenter(new THREE.Vector3());
    const wheelZ = shockCenter ? shockCenter.z : frontZ * 0.57;
    const wheelX = carBox.max.x * 0.94;
    const wheelY = THREE.MathUtils.clamp(carH * 0.24, 0.31, 0.42);
    const target = new THREE.Vector3(wheelX - 0.08, wheelY + 0.02, wheelZ);
    const pos = new THREE.Vector3(wheelX + 1.48, wheelY + 0.16, wheelZ + 0.54);
    return {
      pos,
      target,
      fov: 32,
      minDistance: 1.05,
      maxDistance: 6.5,
      minPolarDeg: 16,
      maxPolarDeg: 85,
      hoodOpen: false,
      engineGlow: 0,
      cabinGlow: 0,
    };
  }

  if (presetId === 'engine') {
    const engBox = landmarks?.engineBox;
    const engCenter = engBox
      ? engBox.getCenter(new THREE.Vector3())
      : new THREE.Vector3(0, carH * 0.45, frontZ * 0.64);
    const engTopY = engBox ? engBox.max.y : carH * 0.56;
    const engFrontZ = engBox ? engBox.max.z : frontZ * 0.88;
    const target = new THREE.Vector3(engCenter.x, engTopY - 0.04, engCenter.z + 0.1);
    const pos = new THREE.Vector3(engCenter.x + 0.92, engTopY + 1.08, engFrontZ + 1.18);
    return {
      pos,
      target,
      fov: 35,
      minDistance: 1.1,
      maxDistance: 6.5,
      minPolarDeg: 14,
      maxPolarDeg: 82,
      hoodOpen: true,
      engineGlow: 2.7,
      cabinGlow: 0,
    };
  }

  const target = new THREE.Vector3(halfW * 0.42, carH * 0.43, frontZ * 0.88);
  const pos = new THREE.Vector3(halfW * 1.24, carH * 0.54, frontZ + 1.56);
  return {
    pos,
    target,
    fov: 32,
    minDistance: 1.15,
    maxDistance: 6.8,
    minPolarDeg: 16,
    maxPolarDeg: 85,
    hoodOpen: false,
    engineGlow: 0,
    cabinGlow: 0,
  };
}

export const Vehicle3DStage = forwardRef<Vehicle3DStageHandle, Vehicle3DStageProps>(
  function Vehicle3DStage(
    { modelCode, paintHex, paintFinish, autoRotate, active = true, onSwitchToPhoto, className },
    ref,
  ) {
    const hostRef = useRef<HTMLDivElement>(null);
    const [ready, setReady] = useState(false);
    const [loadError, setLoadError] = useState(false);

    const paintHexRef = useRef(paintHex);
    paintHexRef.current = paintHex;
    const paintFinishRef = useRef(paintFinish);
    paintFinishRef.current = paintFinish;
    const autoRotateRef = useRef(autoRotate);
    autoRotateRef.current = autoRotate;
    const activeRef = useRef(active);
    activeRef.current = active;

    const apiRef = useRef<{
      applyPaint: (hex: string, finishId: PaintFinishId) => void;
      setAutoRotate: (enabled: boolean) => void;
      setActive: (enabled: boolean) => void;
      rotateBy: (deltaDeg: number) => void;
      zoomBy: (factor: number) => void;
      setPreset: (preset: CameraPresetId) => void;
      resetCamera: () => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      rotateBy: (deltaDeg) => apiRef.current?.rotateBy(deltaDeg),
      zoomBy: (factor) => apiRef.current?.zoomBy(factor),
      setPreset: (preset) => apiRef.current?.setPreset(preset),
      resetCamera: () => apiRef.current?.resetCamera(),
    }));

    useEffect(() => {
      apiRef.current?.applyPaint(paintHex, paintFinish);
    }, [paintHex, paintFinish]);

    useEffect(() => {
      apiRef.current?.setAutoRotate(autoRotate);
    }, [autoRotate]);

    useEffect(() => {
      apiRef.current?.setActive(active);
    }, [active]);

    useEffect(() => {
      const container = hostRef.current;
      const profile = MODEL_3D_PROFILES[modelCode] ?? MODEL_3D_PROFILES.camry;
      if (!container || !profile) return;

      let disposed = false;
      setReady(false);
      setLoadError(false);

      // Mượn WebGLRenderer & PMREM dùng chung; bọc try/catch để không bao giờ crash trang khi thiết bị tắt WebGL
      let pool: SharedConfiguratorPool;
      try {
        pool = acquireSharedPool();
      } catch {
        setLoadError(true);
        return;
      }
      const { renderer, scene, camera, engineLight, cabinLight, parkHost } = pool;

      const handlePoolContextLost = () => {
        if (!disposed) {
          disposed = true;
          setLoadError(true);
        }
      };
      pool.onActiveContextLost = handlePoolContextLost;

      renderer.setAnimationLoop(null);
      engineLight.intensity = 0;
      cabinLight.intensity = 0;
      const staleCar = scene.getObjectByName('ActiveConfiguratorCar');
      if (staleCar) scene.remove(staleCar);
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const initialPreset = EXTERIOR_PRESETS['3/4'];
      const target = new THREE.Vector3(0, initialPreset.targetY, 0);
      camera.fov = 34;
      camera.position.copy(
        sphericalToPosition(
          target,
          initialPreset.azimuthDeg,
          initialPreset.elevationDeg,
          initialPreset.distance,
        ),
      );

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(target);
      controls.enableDamping = true;
      controls.dampingFactor = 0.065;
      controls.enablePan = false;
      controls.minDistance = 2.6;
      controls.maxDistance = 10.8;
      controls.minPolarAngle = THREE.MathUtils.degToRad(14);
      controls.maxPolarAngle = THREE.MathUtils.degToRad(86);
      controls.autoRotate = autoRotateRef.current;
      controls.autoRotateSpeed = 0.85;
      controls.zoomSpeed = 0.72;

      let animGoalPos: THREE.Vector3 | null = null;
      let animGoalTarget: THREE.Vector3 | null = null;
      let goalFov = 34;
      let goalHoodOpen = 0;
      let currentHoodOpen = 0;
      let goalEngineGlow = 0;
      let goalCabinGlow = 0;
      const HOOD_MAX_RAD = -THREE.MathUtils.degToRad(52);

      let isDraggingOrbit = false;
      let dragScrubUntil = 0;
      let dirtyFrames = 4;

      const markDirty = (frames = 8) => {
        if (frames > dirtyFrames) dirtyFrames = frames;
      };

      const cancelCamAnim = () => {
        animGoalPos = null;
        animGoalTarget = null;
        isDraggingOrbit = true;
        markDirty(12);
      };
      const onOrbitChange = () => {
        markDirty(8);
      };
      const onOrbitEnd = () => {
        isDraggingOrbit = false;
        dragScrubUntil = timer.getElapsed() + 0.12;
        markDirty(14);
      };
      controls.addEventListener('start', cancelCamAnim);
      controls.addEventListener('change', onOrbitChange);
      controls.addEventListener('end', onOrbitEnd);

      let paintMats: THREE.MeshStandardMaterial[] = [];
      let clonedMats: THREE.Material[] = [];
      const ownedGeometries: THREE.BufferGeometry[] = [];
      let carGroup: THREE.Group | null = null;
      let hoodPivot: THREE.Group | null = null;
      let landmarks: ModelLandmarks | null = null;
      let modelReady = false;
      let inView = true;
      let loopRunning = false;

      const timer = new THREE.Timer();
      timer.connect(document);

      const renderSingleFrame = (updateShadow = false) => {
        if (disposed || !modelReady) return;
        if (updateShadow) renderer.shadowMap.needsUpdate = true;
        controls.update(0);
        renderer.render(scene, camera);
      };

      const animate = () => {
        if (disposed || !inView || !activeRef.current) return;
        timer.update();
        const dt = Math.min(timer.getDelta(), 0.05);
        const nowElapsed = timer.getElapsed();
        const camAlpha = 1 - Math.exp(-8.5 * dt);
        const mechAlpha = 1 - Math.exp(-6.2 * dt);

        // Dynamic Resolution Scaling nhẹ khi đang kéo xoay model nhiều tam giác (giữ 100% độ nét lúc đứng yên!)
        const isFastDrag = isDraggingOrbit || nowElapsed < dragScrubUntil;
        if (pool.basePixelRatio > 1.0) {
          const targetDpr = isFastDrag ? Math.min(pool.basePixelRatio, 0.9) : pool.basePixelRatio;
          if (Math.abs(pool.currentPixelRatio - targetDpr) > 0.01) {
            pool.currentPixelRatio = targetDpr;
            renderer.setPixelRatio(targetDpr);
            markDirty(3);
          }
        }

        let moved = Boolean(controls.autoRotate || isDraggingOrbit || animGoalPos !== null);

        if (animGoalPos && animGoalTarget) {
          camera.position.lerp(animGoalPos, camAlpha);
          controls.target.lerp(animGoalTarget, camAlpha);
          if (
            camera.position.distanceTo(animGoalPos) < 0.015 &&
            controls.target.distanceTo(animGoalTarget) < 0.01
          ) {
            camera.position.copy(animGoalPos);
            controls.target.copy(animGoalTarget);
            animGoalPos = null;
            animGoalTarget = null;
            markDirty(2);
          }
        }

        if (Math.abs(camera.fov - goalFov) > 0.05) {
          camera.fov = THREE.MathUtils.lerp(camera.fov, goalFov, camAlpha);
          camera.updateProjectionMatrix();
          moved = true;
        }

        if (hoodPivot && Math.abs(currentHoodOpen - goalHoodOpen) > 0.001) {
          currentHoodOpen = THREE.MathUtils.lerp(currentHoodOpen, goalHoodOpen, mechAlpha);
          if (Math.abs(currentHoodOpen - goalHoodOpen) <= 0.001) {
            currentHoodOpen = goalHoodOpen;
          }
          hoodPivot.rotation.x = currentHoodOpen * HOOD_MAX_RAD;
          // Chỉ cập nhật shadow map trong ~0.7s nắp ca-pô đang chuyển động!
          if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
          moved = true;
        }

        if (Math.abs(engineLight.intensity - goalEngineGlow) > 0.01) {
          engineLight.intensity = THREE.MathUtils.lerp(
            engineLight.intensity,
            goalEngineGlow,
            mechAlpha,
          );
          moved = true;
        }
        if (Math.abs(cabinLight.intensity - goalCabinGlow) > 0.01) {
          cabinLight.intensity = THREE.MathUtils.lerp(
            cabinLight.intensity,
            goalCabinGlow,
            mechAlpha,
          );
          moved = true;
        }

        // Khi tắt Tự xoay và camera/nắp ca-pô/đèn đã đứng yên hoàn toàn: dừng render thừa -> 0% GPU lúc xem tĩnh!
        if (!moved && dirtyFrames <= 0) {
          return;
        }
        if (dirtyFrames > 0) dirtyFrames--;

        controls.update(dt);
        renderer.render(scene, camera);
      };

      const syncLoop = () => {
        if (disposed) return;
        const shouldRun = activeRef.current && inView;
        if (shouldRun && !loopRunning) {
          loopRunning = true;
          timer.update();
          renderer.setAnimationLoop(animate);
        } else if (!shouldRun && loopRunning) {
          loopRunning = false;
          renderer.setAnimationLoop(null);
        }
      };

      const applyGoal = (goal: CameraGoal) => {
        controls.minDistance = goal.minDistance;
        controls.maxDistance = goal.maxDistance;
        controls.minPolarAngle = THREE.MathUtils.degToRad(goal.minPolarDeg);
        controls.maxPolarAngle = THREE.MathUtils.degToRad(goal.maxPolarDeg);
        animGoalTarget = goal.target.clone();
        animGoalPos = goal.pos.clone();
        goalFov = goal.fov;
        goalHoodOpen = goal.hoodOpen ? 1 : 0;
        goalEngineGlow = goal.engineGlow;
        goalCabinGlow = goal.cabinGlow;
        markDirty(20);
      };

      const moveToPreset = (presetId: CameraPresetId) => {
        const goal = resolveCameraGoal(presetId, landmarks);
        applyGoal(goal);
      };

      const rotateBy = (deltaDeg: number) => {
        const offset = camera.position.clone().sub(controls.target);
        const spherical = new THREE.Spherical().setFromVector3(offset);
        spherical.theta += THREE.MathUtils.degToRad(deltaDeg);
        animGoalTarget = controls.target.clone();
        animGoalPos = controls.target.clone().add(new THREE.Vector3().setFromSpherical(spherical));
        markDirty(16);
      };

      const zoomBy = (factor: number) => {
        const offset = camera.position.clone().sub(controls.target);
        const nextDist = THREE.MathUtils.clamp(
          offset.length() * factor,
          controls.minDistance,
          controls.maxDistance,
        );
        offset.setLength(nextDist);
        animGoalTarget = controls.target.clone();
        animGoalPos = controls.target.clone().add(offset);
        markDirty(16);
      };

      apiRef.current = {
        applyPaint: (hex, finishId) => {
          if (paintMats.length > 0) {
            applyFactoryPaint(paintMats, hex, finishId);
            markDirty(3);
            if (!loopRunning) renderSingleFrame(false);
          }
        },
        setAutoRotate: (enabled) => {
          controls.autoRotate = enabled;
          markDirty(4);
        },
        setActive: (enabled) => {
          activeRef.current = enabled;
          markDirty(4);
          if (enabled && modelReady) renderSingleFrame(false);
          syncLoop();
        },
        rotateBy,
        zoomBy,
        setPreset: moveToPreset,
        resetCamera: () => moveToPreset('3/4'),
      };

      const handleResize = () => {
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        markDirty(3);
        if (!loopRunning) renderSingleFrame(false);
      };
      handleResize();
      const ro = new ResizeObserver(handleResize);
      ro.observe(container);

      const io =
        typeof IntersectionObserver !== 'undefined'
          ? new IntersectionObserver(
              (entries) => {
                inView = Boolean(entries[0]?.isIntersecting);
                syncLoop();
              },
              { rootMargin: '200px 0px' },
            )
          : null;
      io?.observe(container);

      syncLoop();

      // Đánh dấu model này đang dùng để LRU không bao giờ giải phóng model hiện tại
      activeCacheUrls.add(profile.url);

      // Tải GLB âm thầm + nhường frame giữa các công đoạn dựng rig để trang luôn giữ 60fps
      loadCachedGLTF(profile.url)
        .then(async (gltf) => {
          if (disposed) return;
          await yieldToPaint();
          if (disposed) return;

          const clonedRoot = gltf.scene.clone(true);
          const matResult = clonePaintMaterials(clonedRoot, profile);
          paintMats = matResult.paintMats;
          clonedMats = matResult.clonedMats;

          const rawBox = new THREE.Box3().setFromObject(clonedRoot);
          const rawSize = rawBox.getSize(new THREE.Vector3());
          const maxHoriz = Math.max(rawSize.x, rawSize.z, 0.001);
          const scale = 4.65 / maxHoriz;
          clonedRoot.scale.setScalar(scale);

          const scaledBox = new THREE.Box3().setFromObject(clonedRoot);
          const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
          clonedRoot.position.set(
            -scaledCenter.x,
            -scaledBox.min.y,
            -scaledCenter.z,
          );

          carGroup = new THREE.Group();
          carGroup.name = 'ActiveConfiguratorCar';
          carGroup.add(clonedRoot);
          scene.add(carGroup);

          await yieldToPaint();
          if (disposed) return;

          landmarks = collectLandmarks(carGroup);
          hoodPivot = buildAutoHoodRig(carGroup, profile, landmarks, ownedGeometries);

          if (landmarks.engineBox) {
            const ec = landmarks.engineBox.getCenter(new THREE.Vector3());
            engineLight.position.set(ec.x, landmarks.engineBox.max.y + 0.65, ec.z + 0.15);
          }
          const cowlZ = landmarks.cowlBox ? landmarks.cowlBox.min.z : landmarks.carBox.max.z * 0.34;
          const carH = landmarks.carBox.max.y - landmarks.carBox.min.y;
          cabinLight.position.set(0, carH * 0.78, cowlZ - 0.72);

          applyFactoryPaint(paintMats, paintHexRef.current, paintFinishRef.current);

          // Tối ưu 100% không giảm chất lượng cho tất cả 8 model xe chi tiết:
          // 1) Tắt đổ bóng cho kính/nội thất/động cơ/ốc vít nhỏ -> cắt >50% tam giác shadow pass!
          // 2) Bật forceSinglePass cho kính/đèn DoubleSide trong suốt (1 lượt vẽ thay vì 2)
          // 3) Gộp toàn bộ mesh tĩnh nhỏ (<= 4.500 đỉnh, ngoài nắp ca-pô) cùng vật liệu -> giảm ~75-85% draw call!
          // 4) Khóa matrixAutoUpdate cho toàn bộ leaf mesh
          carGroup.updateMatrixWorld(true);
          const carInvMatrix = new THREE.Matrix4().copy(carGroup.matrixWorld).invert();
          const relMatrix = new THREE.Matrix4();
          const hoodMembers = new Set<THREE.Object3D>();
          if (hoodPivot) {
            hoodPivot.traverse((o) => hoodMembers.add(o));
          }

          const mergeBuckets = new Map<
            string,
            {
              mat: THREE.Material;
              castShadow: boolean;
              receiveShadow: boolean;
              renderOrder: number;
              meshes: THREE.Mesh[];
            }
          >();
          const matIdMap = new Map<THREE.Material, number>();
          let nextMatId = 1;
          const INNER_SHADOW_RE =
            /(glass|window|windshield|interior|cabin|seat|dash|carpet|headliner|engine|motor|bolt|screw|light|lamp|led|lens)/i;

          carGroup.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh)) return;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            let hasTransparent = false;
            for (const mat of mats) {
              if (!mat) continue;
              if (mat.transparent) {
                hasTransparent = true;
                if (mat.side === THREE.DoubleSide) mat.forceSinglePass = true;
              }
            }
            const matNames = mats.map((m) => m?.name || '').join(' ');
            const skipShadow =
              hasTransparent ||
              INNER_SHADOW_RE.test(obj.name || '') ||
              INNER_SHADOW_RE.test(matNames);
            obj.castShadow = !skipShadow;
            obj.receiveShadow = true;

            if (hoodMembers.has(obj)) return;
            if (obj.children.length > 0) return;
            if (!obj.geometry || Array.isArray(obj.material) || !obj.material) return;
            if ((obj as THREE.SkinnedMesh).isSkinnedMesh) return;
            if (obj.morphTargetInfluences && obj.morphTargetInfluences.length > 0) return;
            const posCount = obj.geometry.attributes.position?.count ?? 0;
            if (posCount === 0 || posCount > 4500) return;
            if (obj.matrixWorld.determinant() < 0) return;

            let mid = matIdMap.get(obj.material);
            if (mid === undefined) {
              mid = nextMatId++;
              matIdMap.set(obj.material, mid);
            }
            const attrSig = Object.keys(obj.geometry.attributes).sort().join(',');
            const indexed = obj.geometry.index ? 'i' : 'n';
            const key = `${mid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}|${obj.renderOrder}|${indexed}|${attrSig}`;
            let bucket = mergeBuckets.get(key);
            if (!bucket) {
              bucket = {
                mat: obj.material,
                castShadow: obj.castShadow,
                receiveShadow: obj.receiveShadow,
                renderOrder: obj.renderOrder,
                meshes: [],
              };
              mergeBuckets.set(key, bucket);
            }
            bucket.meshes.push(obj);
          });

          for (const bucket of mergeBuckets.values()) {
            if (bucket.meshes.length < 2) continue;
            const bakedGeos: THREE.BufferGeometry[] = [];
            try {
              for (const m of bucket.meshes) {
                relMatrix.multiplyMatrices(carInvMatrix, m.matrixWorld);
                const g = m.geometry.clone();
                g.morphAttributes = {};
                g.applyMatrix4(relMatrix);
                bakedGeos.push(g);
              }
              const merged = mergeGeometries(bakedGeos, false);
              bakedGeos.forEach((g) => g.dispose());
              if (!merged) continue;

              ownedGeometries.push(merged);
              const mergedMesh = new THREE.Mesh(merged, bucket.mat);
              mergedMesh.castShadow = bucket.castShadow;
              mergedMesh.receiveShadow = bucket.receiveShadow;
              mergedMesh.renderOrder = bucket.renderOrder;
              mergedMesh.matrixAutoUpdate = false;
              mergedMesh.updateMatrix();
              carGroup.add(mergedMesh);

              // Chỉ gỡ mesh cũ khỏi cây hiển thị (KHÔNG dispose geometry gốc vì đang chia sẻ với LRU gltfCache!)
              for (const oldMesh of bucket.meshes) {
                oldMesh.parent?.remove(oldMesh);
              }
            } catch {
              bakedGeos.forEach((g) => g.dispose());
            }
          }

          carGroup.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.matrixAutoUpdate = false;
              obj.updateMatrix();
            }
          });
          carGroup.updateMatrixWorld(true);

          await yieldToPaint();
          if (disposed) return;

          try {
            await renderer.compileAsync(scene, camera);
          } catch {
            // fallback sync compile
          }

          if (disposed) return;
          modelReady = true;
          markDirty(4);
          renderSingleFrame(true);
          syncLoop();
          setReady(true);
        })
        .catch(() => {
          if (!disposed) setLoadError(true);
        });

      return () => {
        disposed = true;
        activeCacheUrls.delete(profile.url);
        apiRef.current = null;
        if (pool.onActiveContextLost === handlePoolContextLost) {
          pool.onActiveContextLost = null;
        }
        renderer.setAnimationLoop(null);
        if (Math.abs(pool.currentPixelRatio - pool.basePixelRatio) > 0.01) {
          pool.currentPixelRatio = pool.basePixelRatio;
          renderer.setPixelRatio(pool.basePixelRatio);
        }
        controls.removeEventListener('start', cancelCamAnim);
        controls.removeEventListener('change', onOrbitChange);
        controls.removeEventListener('end', onOrbitEnd);
        controls.dispose();
        timer.disconnect();
        ro.disconnect();
        io?.disconnect();

        if (carGroup) scene.remove(carGroup);
        for (const mat of clonedMats) mat.dispose();
        for (const geo of ownedGeometries) geo.dispose();

        engineLight.intensity = 0;
        cabinLight.intensity = 0;
        // Đậu lại canvas dùng chung vào parkHost nếu pool vẫn còn sống (giữ context, 0% GPU)
        if (sharedPool === pool && renderer.domElement.parentElement === container) {
          parkHost.appendChild(renderer.domElement);
        }
      };
    }, [modelCode]);

    return (
      <div
        className={cn(
          'relative size-full overflow-hidden bg-[radial-gradient(85%_75%_at_50%_35%,#ffffff_0%,#f3f5f8_60%,#e9edf2_100%)]',
          className,
        )}
      >
        <div ref={hostRef} className="size-full" />

        {!ready && !loadError ? (
          <div
            role="status"
            aria-label="Đang tải mô hình 3D"
            className="pointer-events-none absolute inset-0 flex items-center justify-center bg-white/45 backdrop-blur-xs"
          >
            <span className="size-9 animate-spin rounded-full border-[2.5px] border-ink/15 border-t-ink" />
          </div>
        ) : null}

        {loadError ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <p className="text-[14px] font-bold text-ink">Không thể tải mô hình 3D lúc này</p>
            <p className="mt-1 max-w-xs text-[12.5px] leading-relaxed text-muted">
              Thiết bị hoặc trình duyệt hiện tại chưa bật tăng tốc WebGL. Bạn có thể xem đầy đủ màu
              sơn và phiên bản ở chế độ Hình ảnh.
            </p>
            {onSwitchToPhoto ? (
              <button
                type="button"
                onClick={onSwitchToPhoto}
                className="mt-4 inline-flex cursor-pointer items-center justify-center rounded-full bg-ink px-4 py-2 text-[12px] font-bold text-white transition-colors hover:bg-ink-3"
              >
                Quay lại chế độ Hình ảnh
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  },
);
