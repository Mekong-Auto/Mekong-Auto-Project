import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { getDevice3DProfile } from '../../lib/deviceTier';
import type { PaintFinishId } from '../vehicle/configurator3dOptions';
import {
  getShowroomPaintsForModel,
  isLightPaintHex,
  SHOWROOM_ENVS,
  SHOWROOM_FINISHES,
  SHOWROOM_FLEET,
  type ShowroomCameraPresetId,
  type ShowroomCarSpec,
  type ShowroomEnvId,
  type ShowroomPaintOption,
  type ShowroomPanelKey,
  type ShowroomTourId,
  type ShowroomTurnMode,
} from './showroomCatalog';
import { buildVehicleRig, CarSoundSynth, type VehicleRig } from './showroomRig';

// In-memory LRU binary cache (up to 3 models) so switching back between Camry/Fortuner/Cross skips network fetch
// while still handing buildVehicleRig a fresh scene graph safe for Sutherland-Hodgman panel clipping.
const MAX_GLB_BUFFER_CACHE = 3;
const glbBufferCache = new Map<string, ArrayBuffer>();

async function fetchGlbBuffer(url: string): Promise<ArrayBuffer> {
  const cached = glbBufferCache.get(url);
  if (cached) {
    glbBufferCache.delete(url);
    glbBufferCache.set(url, cached);
    return cached;
  }
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status} loading ${url}`);
  }
  const buf = await resp.arrayBuffer();
  glbBufferCache.set(url, buf);
  if (glbBufferCache.size > MAX_GLB_BUFFER_CACHE) {
    const oldestKey = glbBufferCache.keys().next().value;
    if (oldestKey) glbBufferCache.delete(oldestKey);
  }
  return buf;
}

interface ExplodableTarget {
  obj: THREE.Object3D;
  group: string;
  origPos: THREE.Vector3;
  explodeVec: THREE.Vector3;
  panelKey?: ShowroomPanelKey;
}

interface PaintSnapshot {
  color: THREE.Color;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
}

interface TourEvent {
  at: number;
  run: () => void;
}

interface TourSpec {
  posCurve: THREE.CatmullRomCurve3;
  tgtCurve: THREE.CatmullRomCurve3;
  fovKeys: Array<[number, number]>;
  onEnter?: () => void;
  events: TourEvent[];
}

export interface ShowroomUiSnapshot {
  carIndex: number;
  activeCar: ShowroomCarSpec;
  activeEnv: ShowroomEnvId;
  stageTheme: 'light' | 'dark';
  loading: boolean;
  loadingModelName: string;
  webglError: string | null;
  paintCode: string;
  paintLabel: string;
  availablePaints: ShowroomPaintOption[];
  paintFinish: PaintFinishId;
  hasTwoToneRoof: boolean;
  twoToneRoof: boolean;
  activeCamPreset: ShowroomCameraPresetId;
  autoRotate: boolean;
  soundEnabled: boolean;
  isPickup: boolean;
  hasSunroof: boolean;
  panels: Record<ShowroomPanelKey, { available: boolean; open: boolean }>;
  lights: {
    drl: boolean;
    headMode: 0 | 1 | 2;
    brake: boolean;
    cabin: boolean;
    turnMode: ShowroomTurnMode;
  };
  speedKmh: number;
  steerDeg: number;
  explodePct: number;
  tour: {
    active: boolean;
    paused: boolean;
    id: ShowroomTourId | null;
    title: string;
    durationSec: number;
  };
}

export interface ShowroomEngineCallbacks {
  onUiChange: (snapshot: ShowroomUiSnapshot) => void;
  onTourProgress?: (pct: number, timeLabel: string) => void;
  onToast?: (message: string) => void;
  onFirstInteract?: () => void;
}

const INNOVA_BODY_OBJECTS = new Set([
  'object_18',
  'object_19',
  'object_21',
  'object_23',
  'object_24',
  'object_25',
  'object_27',
  'object_36',
  'object_62',
  'object_70',
]);
const INNOVA_FRONT_LIGHT_OBJECTS = new Set(['object_26', 'object_74', 'object_76']);
const INNOVA_REAR_LIGHT_OBJECTS = new Set(['object_68', 'object_69', 'object_75', 'object_77']);

function classifyMesh(
  mesh: THREE.Mesh,
  modelBox: THREE.Box3,
  carCenter: THREE.Vector3,
  frontDirZ: number,
  carConfig: ShowroomCarSpec,
): string {
  const n = (mesh.name || '').toLowerCase();
  const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).filter(Boolean);
  const mNames = mats.map((m) => (m.name || '').toLowerCase()).join(' ');
  const all = `${n} ${mNames}`;

  const mb = new THREE.Box3().setFromObject(mesh);
  const center = mb.getCenter(new THREE.Vector3());
  const size = mb.getSize(new THREE.Vector3());
  const carSize = modelBox.getSize(new THREE.Vector3());

  if (n.startsWith('mech_eng_') || mNames.includes('proeng_')) return 'engine';
  if (
    n.startsWith('mech_trunk_') ||
    n.startsWith('mech_bed_') ||
    mNames.includes('mech_trunk') ||
    n.includes('cargo') ||
    n.includes('spare')
  ) {
    return 'trunk_bay';
  }
  if (
    n.startsWith('mech_exh_') ||
    n.startsWith('mech_under_') ||
    n.startsWith('mech_susp_') ||
    n.startsWith('mech_drive_') ||
    all.includes('underbody') ||
    all.includes('exhaust') ||
    all.includes('chassis') ||
    all.includes('axle')
  ) {
    return 'underbody';
  }
  if (
    !mesh.userData._wheelRemainder &&
    (mesh.userData._isWheelMesh ||
      ((all.includes('wheel') ||
        all.includes('tire') ||
        all.includes('tyre') ||
        /(?:^|[\s_.-])rims?(?:$|[\s_.-]|\d)/.test(all) ||
        all.includes('brake') ||
        all.includes('caliper') ||
        all.includes('rotor') ||
        all.includes('alloy')) &&
        !n.includes('door') &&
        !n.includes('boot') &&
        !n.includes('steering') &&
        !n.includes('pedal') &&
        !n.includes('arch') &&
        !n.includes('liner')))
  ) {
    return 'wheels';
  }

  // Explicit architectural layer map for Innova Cross (Object_4..Object_78 generic node names)
  if (carConfig.id === 'innova_zenix_2023') {
    if (n === 'object_78') return 'glass';
    if (INNOVA_FRONT_LIGHT_OBJECTS.has(n)) return 'lights_front';
    if (INNOVA_REAR_LIGHT_OBJECTS.has(n)) return 'lights_rear';
    if (n === 'object_22') return 'underbody';
    if (
      INNOVA_BODY_OBJECTS.has(n) ||
      n.includes('frontplate') ||
      n.includes('rearplate')
    ) {
      return 'body';
    }
    if (n.startsWith('object_') || n.startsWith('innova_pro_')) return 'interior';
  }

  if (
    all.includes('window') ||
    all.includes('windshield') ||
    all.includes('glass_tint') ||
    all.includes('glass_front') ||
    all.includes('glass_rear') ||
    all.includes('glass_panoramic') ||
    (mats.length > 0 &&
      mats.every(
        (m) =>
          m.transparent &&
          m.opacity < 0.35 &&
          !all.includes('red') &&
          !all.includes('tail') &&
          !all.includes('lamp') &&
          !all.includes('light'),
      ))
  ) {
    return 'glass';
  }
  if (
    !all.includes('buckle') &&
    (all.includes('taillight') ||
      all.includes('headlight') ||
      all.includes('headlamp') ||
      all.includes('lensred') ||
      all.includes('lensamber') ||
      all.includes('lamp') ||
      all.includes('drl') ||
      all.includes('signal') ||
      all.includes('indicator'))
  ) {
    return (center.z - carCenter.z) * frontDirZ >= 0 ? 'lights_front' : 'lights_rear';
  }
  if (
    n.startsWith('int_') ||
    n.includes('_int_') ||
    all.includes('seat') ||
    all.includes('dash') ||
    all.includes('steering') ||
    all.includes('cockpit') ||
    all.includes('console') ||
    all.includes('cluster') ||
    all.includes('carpet') ||
    all.includes('headliner') ||
    all.includes('leather') ||
    all.includes('doorcard') ||
    all.includes('doortrim') ||
    all.includes('buckle')
  ) {
    return 'interior';
  }
  if (
    mats.some((m) => carConfig.paintMats.includes(m.name) || carConfig.roofMats.includes(m.name))
  ) {
    return 'body';
  }
  const relY = (center.y - modelBox.min.y) / Math.max(carSize.y, 0.1);
  if (relY < 0.2 && size.y < 0.35) return 'underbody';
  return 'body';
}

function detectFrontDirection(root: THREE.Object3D): number {
  const engBox = new THREE.Box3();
  let found = false;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.name.toLowerCase().startsWith('mech_eng_')) {
      engBox.expandByObject(obj);
      found = true;
    }
  });
  if (found && !engBox.isEmpty()) {
    return engBox.getCenter(new THREE.Vector3()).z >= 0 ? 1 : -1;
  }
  return 1;
}

function worldVecToParentLocal(
  worldVec: THREE.Vector3,
  parent: THREE.Object3D | null,
): THREE.Vector3 {
  const out = worldVec.clone();
  if (!parent) return out;
  const parentInvRot = new THREE.Quaternion();
  const pScale = new THREE.Vector3();
  parent.getWorldQuaternion(parentInvRot).invert();
  parent.getWorldScale(pScale);
  out.applyQuaternion(parentInvRot).divide(pScale);
  return out;
}

/**
 * Clean uniform-vector architectural strata so components within the same subsystem
 * (entire engine bay, entire cabin, entire glass canopy, outer body shell) stay locked
 * together as cohesive museum-grade layers instead of scattering individual bolts/buttons!
 */
function computeLayerWorldExplodeVector(group: string, frontZ: number): THREE.Vector3 {
  switch (group) {
    case 'underbody':
      return new THREE.Vector3(0, 0, 0);
    case 'engine':
      return new THREE.Vector3(0, 0.18, frontZ * 0.88);
    case 'trunk_bay':
      return new THREE.Vector3(0, 0.16, -frontZ * 0.78);
    case 'interior':
      return new THREE.Vector3(0, 0.36, 0);
    case 'lights_front':
      return new THREE.Vector3(0, 0.58, frontZ * 0.78);
    case 'lights_rear':
      return new THREE.Vector3(0, 0.58, -frontZ * 0.78);
    case 'body':
      return new THREE.Vector3(0, 1.08, 0);
    case 'glass':
      return new THREE.Vector3(0, 1.64, 0);
    default:
      return new THREE.Vector3(0, 0.92, 0);
  }
}

function sampleFovKeys(keys: Array<[number, number]>, u: number): number {
  if (!keys.length) return 36;
  if (u <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (u >= t0 && u <= t1) {
      const k = (u - t0) / Math.max(1e-5, t1 - t0);
      const s = k * k * (3 - 2 * k);
      return THREE.MathUtils.lerp(v0, v1, s);
    }
  }
  return keys[keys.length - 1][1];
}

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export class Showroom3DEngine {
  private readonly stageEl: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: ShowroomEngineCallbacks;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private controls: OrbitControls | null = null;
  private timer: THREE.Timer | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private studioEnvTex: THREE.Texture | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private bloomActive = false;

  private hemiLight: THREE.HemisphereLight | null = null;
  private keyLight: THREE.DirectionalLight | null = null;
  private fillLight: THREE.DirectionalLight | null = null;
  private rimLight: THREE.DirectionalLight | null = null;
  private cabinLight: THREE.PointLight | null = null;

  private floorMat: THREE.MeshStandardMaterial | null = null;
  private ringMat: THREE.MeshBasicMaterial | null = null;
  private roadDashMat: THREE.MeshBasicMaterial | null = null;
  private roadDashesGroup: THREE.Group | null = null;
  private contactShadow: THREE.Mesh | null = null;
  private stageDisposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture> = [];

  private dracoLoader: DRACOLoader | null = null;
  private gltfLoader: GLTFLoader | null = null;
  private readonly soundSynth = new CarSoundSynth();

  private disposed = false;
  private loadToken = 0;
  private staggerTimers: number[] = [];

  // Adaptive quality & demand rendering
  private basePixelRatio = 1;
  private currentPixelRatio = 1;
  private isDraggingOrbit = false;
  private drsRestoreTimer = 0;
  private dirtyFrames = 4;
  private lastCamPos = new THREE.Vector3();
  private lastCamTarget = new THREE.Vector3();
  private hasInteracted = false;

  // Scratch vectors (0 allocations in frame loop)
  private readonly tmpSteerQuat = new THREE.Quaternion();
  private readonly tourPosTmp = new THREE.Vector3();
  private readonly tourTgtTmp = new THREE.Vector3();

  // Active vehicle state
  private carIndex = 0;
  private activeCar: ShowroomCarSpec = SHOWROOM_FLEET[0];
  private activeEnv: ShowroomEnvId = 'bright';
  private loading = true;
  private loadingModelName = SHOWROOM_FLEET[0].name;
  private webglError: string | null = null;

  private modelRoot: THREE.Object3D | null = null;
  private rig: VehicleRig | null = null;
  private modelCenter = new THREE.Vector3(0, 0.72, 0);
  private modelSize = new THREE.Vector3(2.0, 1.5, 4.6);
  private frontDirZ = 1;

  private parts: ExplodableTarget[] = [];
  private paintMaterials: THREE.MeshStandardMaterial[] = [];
  private roofMaterials: THREE.MeshStandardMaterial[] = [];
  private originalPaintSnapshots = new Map<THREE.MeshStandardMaterial, PaintSnapshot>();

  private paintCode = SHOWROOM_FLEET[0].defaultColor;
  private paintLabel = '3U5 · Đỏ';
  private availablePaints: ShowroomPaintOption[] = getShowroomPaintsForModel(
    SHOWROOM_FLEET[0].modelCode,
  );
  private paintFinish: PaintFinishId = 'gloss';
  private twoToneRoof = false;

  private lights = {
    drl: true,
    headMode: 0 as 0 | 1 | 2,
    brake: false,
    cabin: true,
    turnMode: 'off' as ShowroomTurnMode,
    headCurrent: 0,
    brakeCurrent: 0,
    turnLCurrent: 0,
    turnRCurrent: 0,
    prevBlinkHigh: false,
    welcomeTimer: -1,
  };

  private drive = {
    speedTargetKmh: 0,
    speedCurrentKmh: 0,
    steerTargetDeg: 0,
    steerCurrentRad: 0,
    roadScrollZ: 0,
    bodyPitchCurrent: 0,
  };

  private explodeTarget = 0;
  private explodeCurrent = 0;
  private explodePlaying = false;

  private soundEnabled = false;
  private activeCamPreset: ShowroomCameraPresetId = 'hero';
  private camAnim: {
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTgt: THREE.Vector3;
    endTgt: THREE.Vector3;
    t: number;
    dur: number;
  } | null = null;

  private tour = {
    active: false,
    paused: false,
    id: null as ShowroomTourId | null,
    title: '',
    duration: 18,
    elapsed: 0,
    posCurve: null as THREE.CatmullRomCurve3 | null,
    tgtCurve: null as THREE.CatmullRomCurve3 | null,
    fovKeys: [] as Array<[number, number]>,
    events: [] as TourEvent[],
    firedEvents: new Set<number>(),
    prevEnv: null as ShowroomEnvId | null,
    lastProgressEmitSec: -1,
  };

  constructor(
    stageEl: HTMLElement,
    canvas: HTMLCanvasElement,
    initialCarIndex: number,
    callbacks: ShowroomEngineCallbacks,
  ) {
    this.stageEl = stageEl;
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.carIndex = THREE.MathUtils.clamp(initialCarIndex, 0, SHOWROOM_FLEET.length - 1);
    this.activeCar = SHOWROOM_FLEET[this.carIndex];
    this.loadingModelName = this.activeCar.name;

    this.initRendererAndScene();
  }

  private initRendererAndScene() {
    const profile = getDevice3DProfile();

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: profile.antialias,
        powerPreference: 'high-performance',
        outputBufferType: profile.tier === 'high' ? THREE.HalfFloatType : THREE.UnsignedByteType,
        preserveDrawingBuffer: false,
      });
    } catch {
      this.loading = false;
      this.webglError =
        'Thiết bị hoặc trình duyệt hiện tại chưa bật tăng tốc phần cứng WebGL nên không thể hiển thị mô hình 3D.';
      this.emitUi();
      return;
    }

    const renderer = this.renderer;
    this.basePixelRatio = Math.min(window.devicePixelRatio || 1, profile.maxPixelRatio);
    this.currentPixelRatio = this.basePixelRatio;
    renderer.setPixelRatio(this.basePixelRatio);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = SHOWROOM_ENVS.bright.exposure;
    renderer.shadowMap.enabled = profile.enableShadows;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    // Update shadow map only when car geometry/doors/wheels/env actually change
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = profile.enableShadows;

    this.canvas.addEventListener('webglcontextlost', this.onContextLost, false);
    this.canvas.addEventListener('pointerdown', this.onCanvasPointerDown);

    // Chỉ bật hậu kỳ Bloom trên máy GPU rời (`high` tier) để tiết kiệm ~30-40% GPU fill rate trên laptop phổ thông
    this.bloomPass =
      profile.tier === 'high'
        ? new UnrealBloomPass(
            new THREE.Vector2(
              this.stageEl.clientWidth || window.innerWidth,
              this.stageEl.clientHeight || window.innerHeight,
            ),
            0.12,
            0.28,
            3.2,
          )
        : null;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(SHOWROOM_ENVS.bright.bg);
    scene.fog = new THREE.Fog(SHOWROOM_ENVS.bright.fog, 14, 34);
    this.scene = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    this.studioEnvTex = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmrem.dispose();
    scene.environment = this.studioEnvTex;
    scene.environmentIntensity = SHOWROOM_ENVS.bright.envInt;

    const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.04, 120);
    camera.position.set(3.8, 1.8, 4.4);
    this.camera = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.enablePan = false;
    controls.minDistance = 0.45;
    controls.maxDistance = 14;
    controls.maxPolarAngle = Math.PI * 0.492;
    controls.target.set(0, 0.72, 0);
    controls.autoRotate = false;
    controls.autoRotateSpeed = 1.05;
    controls.addEventListener('start', this.onControlsStart);
    controls.addEventListener('end', this.onControlsEnd);
    controls.addEventListener('change', this.onControlsChange);
    this.controls = controls;

    // 3-Point Studio + Cabin Interior Lighting Rig
    const env = SHOWROOM_ENVS.bright;
    this.hemiLight = new THREE.HemisphereLight(env.hemiSky, env.hemiGround, env.hemiInt);
    scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(env.keyColor, env.keyInt);
    this.keyLight.position.set(5.5, 8.0, 5.2);
    this.keyLight.castShadow = profile.enableShadows;
    if (profile.enableShadows && profile.shadowMapSize > 0) {
      this.keyLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
      this.keyLight.shadow.camera.left = -4.2;
      this.keyLight.shadow.camera.right = 4.2;
      this.keyLight.shadow.camera.top = 4.2;
      this.keyLight.shadow.camera.bottom = -4.2;
      this.keyLight.shadow.camera.near = 1;
      this.keyLight.shadow.camera.far = 22;
      this.keyLight.shadow.bias = -0.0003;
      this.keyLight.shadow.normalBias = 0.025;
    }
    scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(env.fillColor, env.fillInt);
    this.fillLight.position.set(-6.0, 4.0, 3.5);
    scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(env.rimColor, env.rimInt);
    this.rimLight.position.set(-3.5, 5.2, -6.5);
    scene.add(this.rimLight);

    this.cabinLight = new THREE.PointLight(0xfff4e4, 1.8, 4.5, 2);
    this.cabinLight.position.set(0, 1.25, 0.05);
    scene.add(this.cabinLight);

    // Studio Floor, Turntable Ring, Contact Shadow & Rolling Road Dashes
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    this.floorMat = new THREE.MeshStandardMaterial({
      color: env.floor,
      roughness: env.floorRough,
      metalness: 0.06,
    });
    const floorGeo = new THREE.CircleGeometry(26, 72);
    const floorMesh = new THREE.Mesh(floorGeo, this.floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.002;
    floorMesh.receiveShadow = true;
    floorMesh.matrixAutoUpdate = false;
    floorMesh.updateMatrix();
    stageGroup.add(floorMesh);
    this.stageDisposables.push(floorGeo, this.floorMat);

    this.ringMat = new THREE.MeshBasicMaterial({
      color: env.ringColor,
      transparent: true,
      opacity: env.ringOpacity,
      side: THREE.DoubleSide,
    });
    const ringGeo = new THREE.RingGeometry(2.74, 2.775, 96);
    const ringMesh = new THREE.Mesh(ringGeo, this.ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.001;
    ringMesh.matrixAutoUpdate = false;
    ringMesh.updateMatrix();
    stageGroup.add(ringMesh);
    this.stageDisposables.push(ringGeo, this.ringMat);

    this.roadDashesGroup = new THREE.Group();
    this.roadDashMat = new THREE.MeshBasicMaterial({
      color: env.roadDashColor,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const dashGeo = new THREE.PlaneGeometry(0.08, 1.05);
    dashGeo.rotateX(-Math.PI / 2);
    for (let i = -7; i <= 7; i++) {
      for (const x of [-1.75, 1.75]) {
        const dash = new THREE.Mesh(dashGeo, this.roadDashMat);
        dash.position.set(x, 0.0015, i * 2.2);
        dash.matrixAutoUpdate = false;
        dash.updateMatrix();
        this.roadDashesGroup.add(dash);
      }
    }
    stageGroup.add(this.roadDashesGroup);
    this.stageDisposables.push(dashGeo, this.roadDashMat);

    this.contactShadow = this.makeContactShadowMesh();
    stageGroup.add(this.contactShadow);

    // Local /draco/ decoder + Meshopt (0 external CDN dependencies!)
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('/draco/');
    this.gltfLoader = new GLTFLoader()
      .setDRACOLoader(this.dracoLoader)
      .setMeshoptDecoder(MeshoptDecoder);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.stageEl);
    window.addEventListener('resize', this.handleResize);
    this.handleResize();

    this.timer = new THREE.Timer();
    this.timer.connect(document);

    this.applyEnvironment('bright', true);
    renderer.setAnimationLoop(this.animate);
    void this.selectCar(this.carIndex);
  }

  private makeContactShadowMesh(): THREE.Mesh {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(128, 128, 20, 128, 128, 124);
      g.addColorStop(0, 'rgba(10,12,16,0.44)');
      g.addColorStop(0.55, 'rgba(10,12,16,0.18)');
      g.addColorStop(1, 'rgba(10,12,16,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(3.2, 5.8);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    this.stageDisposables.push(tex, geo, mat);
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.002;
    return m;
  }

  private onContextLost = (event: Event) => {
    event.preventDefault();
    this.renderer?.setAnimationLoop(null);
    this.loading = false;
    this.webglError =
      'Phiên đồ họa 3D đã bị tạm dừng bởi trình duyệt. Vui lòng tải lại để tiếp tục.';
    this.emitUi();
  };

  private onCanvasPointerDown = () => {
    if (!this.hasInteracted) {
      this.hasInteracted = true;
      this.callbacks.onFirstInteract?.();
    }
    this.camAnim = null;
    if (this.tour.active) this.stopTour(false);
    this.requestRender(8);
  };

  private onControlsStart = () => {
    this.isDraggingOrbit = true;
    this.requestRender(12);
  };

  private onControlsEnd = () => {
    this.isDraggingOrbit = false;
    this.requestRender(6);
  };

  private onControlsChange = () => {
    this.requestRender(3);
  };

  private requestRender(frames = 4, updateShadow = false) {
    this.dirtyFrames = Math.max(this.dirtyFrames, frames);
    if (updateShadow && this.renderer && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  public handleResize = () => {
    if (this.disposed || !this.renderer || !this.camera) return;
    const w = this.stageEl.clientWidth || window.innerWidth;
    const h = this.stageEl.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.bloomPass?.setSize(w, h);
    this.requestRender(4);
  };

  private clearStaggerTimers() {
    for (const id of this.staggerTimers) window.clearTimeout(id);
    this.staggerTimers = [];
  }

  private disposeCurrentModel() {
    this.stopTour(true);
    this.clearStaggerTimers();

    if (this.rig?.dynamicLights) {
      this.rig.dynamicLights.dispose();
    }
    this.rig = null;

    if (!this.modelRoot || !this.scene) return;
    this.scene.remove(this.modelRoot);
    this.modelRoot.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry?.dispose();
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const mat of mats) {
          if (!mat) continue;
          for (const val of Object.values(mat)) {
            if (val && typeof val === 'object' && 'isTexture' in val) {
              (val as THREE.Texture).dispose();
            }
          }
          mat.dispose();
        }
      }
    });
    this.modelRoot = null;
    this.parts = [];
    this.paintMaterials = [];
    this.roofMaterials = [];
    this.originalPaintSnapshots.clear();
  }

  // ==========================================================================
  // PUBLIC API FOR REACT PAGE
  // ==========================================================================
  public getUiSnapshot(): ShowroomUiSnapshot {
    const env = SHOWROOM_ENVS[this.activeEnv] ?? SHOWROOM_ENVS.bright;
    const panelState = (key: ShowroomPanelKey) => {
      const p = this.rig?.panels[key];
      return { available: Boolean(p), open: Boolean(p && p.openTarget > 0.5) };
    };
    return {
      carIndex: this.carIndex,
      activeCar: this.activeCar,
      activeEnv: this.activeEnv,
      stageTheme: env.hudTheme,
      loading: this.loading,
      loadingModelName: this.loadingModelName,
      webglError: this.webglError,
      paintCode: this.paintCode,
      paintLabel: this.paintLabel,
      availablePaints: this.availablePaints,
      paintFinish: this.paintFinish,
      hasTwoToneRoof: this.roofMaterials.length > 0,
      twoToneRoof: this.twoToneRoof,
      activeCamPreset: this.activeCamPreset,
      autoRotate: Boolean(this.controls?.autoRotate),
      soundEnabled: this.soundEnabled,
      isPickup: Boolean(this.rig?.capabilities.isPickup),
      hasSunroof: Boolean(this.rig?.panels.sunroof),
      panels: {
        hood: panelState('hood'),
        trunk: panelState('trunk'),
        doorFL: panelState('doorFL'),
        doorFR: panelState('doorFR'),
        doorRL: panelState('doorRL'),
        doorRR: panelState('doorRR'),
        sunroof: panelState('sunroof'),
      },
      lights: {
        drl: this.lights.drl,
        headMode: this.lights.headMode,
        brake: this.lights.brake,
        cabin: this.lights.cabin,
        turnMode: this.lights.turnMode,
      },
      speedKmh: Math.round(this.drive.speedTargetKmh),
      steerDeg: Math.round(this.drive.steerTargetDeg),
      explodePct: Math.round(this.explodeTarget * 100),
      tour: {
        active: this.tour.active,
        paused: this.tour.paused,
        id: this.tour.id,
        title: this.tour.title,
        durationSec: this.tour.duration,
      },
    };
  }

  private emitUi() {
    if (this.disposed) return;
    this.callbacks.onUiChange(this.getUiSnapshot());
  }

  public async selectCar(index: number) {
    if (this.disposed || !this.gltfLoader || !this.scene || !this.renderer || !this.camera) return;
    const clamped = THREE.MathUtils.clamp(index, 0, SHOWROOM_FLEET.length - 1);
    const car = SHOWROOM_FLEET[clamped];
    this.carIndex = clamped;
    this.activeCar = car;
    this.loading = true;
    this.loadingModelName = car.name;
    this.emitUi();

    const token = ++this.loadToken;

    try {
      const buffer = await fetchGlbBuffer(car.glb);
      if (this.disposed || token !== this.loadToken) return;

      const gltf: GLTF = await this.gltfLoader.parseAsync(buffer.slice(0), '');
      if (this.disposed || token !== this.loadToken) return;

      await new Promise<void>((r) => window.requestAnimationFrame(() => r()));
      if (this.disposed || token !== this.loadToken) return;

      this.disposeCurrentModel();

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
      this.modelCenter = center;
      this.modelSize = size;
      this.frontDirZ = detectFrontDirection(root);

      this.rig = buildVehicleRig(root, box, center, size, this.frontDirZ, car);

      await new Promise<void>((r) => window.requestAnimationFrame(() => r()));
      if (this.disposed || token !== this.loadToken) return;

      this.contactShadow?.scale.set(size.x * 0.85, size.z * 0.36, 1);
      this.cabinLight?.position.set(0, box.min.y + size.y * 0.78, 0);

      const seenPaint = new Set<THREE.MeshStandardMaterial>();
      const seenRoof = new Set<THREE.MeshStandardMaterial>();

      // Track meshes owned by rigid pivots (wheels, articulated panels, steering wheel)
      // so Exploded View moves each rigid pivot intact instead of tearing sub-meshes apart!
      const rigidOwnedMeshes = new Set<THREE.Object3D>();
      const registerPivotAssembly = (
        pivot: THREE.Object3D,
        meshes: THREE.Mesh[],
        group: string,
        worldVec: THREE.Vector3,
        panelKey?: ShowroomPanelKey,
      ) => {
        for (const m of meshes) rigidOwnedMeshes.add(m);
        this.parts.push({
          obj: pivot,
          group,
          origPos: pivot.position.clone(),
          explodeVec: worldVecToParentLocal(worldVec, pivot.parent),
          panelKey,
        });
      };

      if (this.rig) {
        const f = this.frontDirZ;
        for (const qKey of ['FL', 'FR', 'RL', 'RR'] as const) {
          const w = this.rig.wheels[qKey];
          if (!w) continue;
          const sx = qKey.endsWith('L') ? 1 : -1;
          const sz = qKey.startsWith('F') ? f : -f;
          registerPivotAssembly(
            w.steerPivot,
            w.meshes,
            'wheels',
            new THREE.Vector3(sx * 0.86, 0.04, sz * 0.18),
          );
        }

        const panelExplodeVectors: Record<ShowroomPanelKey, THREE.Vector3> = {
          hood: new THREE.Vector3(0, 1.08, f * 0.44),
          trunk: new THREE.Vector3(0, 0.84, -f * 0.56),
          sunroof: new THREE.Vector3(0, 1.66, 0),
          doorFL: new THREE.Vector3(0.92, 0.28, f * 0.06),
          doorFR: new THREE.Vector3(-0.92, 0.28, f * 0.06),
          doorRL: new THREE.Vector3(0.92, 0.28, -f * 0.06),
          doorRR: new THREE.Vector3(-0.92, 0.28, -f * 0.06),
        };
        for (const key of Object.keys(this.rig.panels) as ShowroomPanelKey[]) {
          const panel = this.rig.panels[key];
          if (!panel) continue;
          registerPivotAssembly(
            panel.pivot,
            panel.meshes,
            key === 'sunroof' ? 'glass' : 'body',
            panelExplodeVectors[key],
            key,
          );
        }

        if (this.rig.steering) {
          registerPivotAssembly(
            this.rig.steering.pivot,
            this.rig.steering.meshes,
            'interior',
            new THREE.Vector3(0, 0.36, 0),
          );
        }
      }

      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) || obj.userData._fullyReplaced) return;
        if (obj.parent?.name === 'Rig_DynamicLights') return;

        const group = classifyMesh(obj, box, center, this.frontDirZ, car);
        obj.castShadow =
          group === 'body' ||
          group === 'wheels' ||
          group === 'lights_front' ||
          group === 'lights_rear';
        obj.receiveShadow = true;

        const mats = (Array.isArray(obj.material) ? obj.material : [obj.material]).filter(Boolean);
        for (const m of mats) {
          if (m.transparent && m.side === THREE.DoubleSide) {
            m.forceSinglePass = true;
          }
          if (m instanceof THREE.MeshStandardMaterial) {
            if (car.paintMats.includes(m.name)) seenPaint.add(m);
            if (car.roofMats.includes(m.name)) seenRoof.add(m);
          }
        }

        if (rigidOwnedMeshes.has(obj)) return;

        const worldVec = computeLayerWorldExplodeVector(group, this.frontDirZ);
        this.parts.push({
          obj,
          group,
          origPos: obj.position.clone(),
          explodeVec: worldVecToParentLocal(worldVec, obj.parent),
        });
      });

      this.paintMaterials = [...seenPaint];
      this.roofMaterials = [...seenRoof];

      for (const m of [...this.paintMaterials, ...this.roofMaterials]) {
        const phys = m as THREE.MeshPhysicalMaterial;
        this.originalPaintSnapshots.set(m, {
          color: m.color.clone(),
          metalness: m.metalness,
          roughness: m.roughness,
          clearcoat: 'clearcoat' in phys ? (phys.clearcoat ?? 0) : 0,
          clearcoatRoughness: 'clearcoatRoughness' in phys ? (phys.clearcoatRoughness ?? 0.03) : 0.03,
        });
      }

      // Reset per-car interactive state
      this.explodeTarget = 0;
      this.explodeCurrent = 0;
      this.explodePlaying = false;
      this.drive.speedTargetKmh = 0;
      this.drive.speedCurrentKmh = 0;
      this.drive.steerTargetDeg = 0;
      this.drive.steerCurrentRad = 0;
      this.drive.bodyPitchCurrent = 0;
      this.lights.headMode = 0;
      this.lights.brake = false;
      this.lights.turnMode = 'off';
      this.lights.drl = true;
      this.lights.cabin = true;
      this.lights.welcomeTimer = -1;

      const carPaints = getShowroomPaintsForModel(car.modelCode);
      this.availablePaints = carPaints;
      const defPaint = carPaints.find((p) => p.code === car.defaultColor) ?? carPaints[0];
      this.paintFinish = 'gloss';
      this.twoToneRoof = Boolean(defPaint.twoToneRoof);
      this.applyPaintOption(defPaint, true);
      this.syncBloomState();
      this.jumpToCameraPreset('hero', true);

      // Compile shaders asynchronously before revealing so the first drag/glide is silky 60fps
      await this.renderer.compileAsync(this.scene, this.camera);
      if (this.disposed || token !== this.loadToken) return;

      this.loading = false;
      this.requestRender(6, true);
      this.emitUi();
    } catch {
      if (this.disposed || token !== this.loadToken) return;
      this.loading = false;
      this.emitUi();
      this.callbacks.onToast?.('Không thể tải mô hình xe này. Vui lòng thử lại.');
    }
  }

  public applyPaintOption(option: ShowroomPaintOption, silentUi = false, preserveRoofToggle = false) {
    this.paintCode = option.code;
    this.paintLabel = `${option.code} · ${option.name}`;
    if (!preserveRoofToggle && this.roofMaterials.length > 0 && option.twoToneRoof !== undefined) {
      this.twoToneRoof = option.twoToneRoof;
    }
    const finish =
      SHOWROOM_FINISHES.find((f) => f.id === this.paintFinish) ?? SHOWROOM_FINISHES[0];
    const col = new THREE.Color(option.hex);
    const light = isLightPaintHex(option.hex);
    const effectiveMetalness =
      finish.id === 'gloss' && light
        ? 0.24
        : finish.id === 'metallic' && light
          ? 0.52
          : finish.metalness;

    for (const m of this.paintMaterials) {
      m.color.copy(col);
      m.metalness = effectiveMetalness;
      m.roughness = finish.roughness;
      if ('clearcoat' in m) {
        const phys = m as THREE.MeshPhysicalMaterial;
        phys.clearcoat = finish.clearcoat;
        phys.clearcoatRoughness = finish.clearcoatRoughness;
      }
      m.needsUpdate = true;
    }

    for (const m of this.roofMaterials) {
      if (this.twoToneRoof) {
        m.color.set('#0a0c10');
        m.metalness = 0.52;
        m.roughness = 0.03;
        if ('clearcoat' in m) (m as THREE.MeshPhysicalMaterial).clearcoat = 1.0;
      } else {
        m.color.copy(col);
        m.metalness = effectiveMetalness;
        m.roughness = finish.roughness;
        if ('clearcoat' in m) {
          const phys = m as THREE.MeshPhysicalMaterial;
          phys.clearcoat = finish.clearcoat;
          phys.clearcoatRoughness = finish.clearcoatRoughness;
        }
      }
      m.needsUpdate = true;
    }

    this.requestRender(4);
    if (!silentUi) this.emitUi();
  }

  public setPaintFinish(finishId: PaintFinishId) {
    this.paintFinish = finishId;
    const match =
      this.availablePaints.find((p) => p.code === this.paintCode) ?? this.availablePaints[0];
    if (match) this.applyPaintOption(match, false, true);
  }

  public setTwoToneRoof(enabled: boolean) {
    this.twoToneRoof = enabled;
    const match =
      this.availablePaints.find((p) => p.code === this.paintCode) ?? this.availablePaints[0];
    if (match) this.applyPaintOption(match, false, true);
  }

  public resetOriginalPaint() {
    for (const [m, snap] of this.originalPaintSnapshots.entries()) {
      m.color.copy(snap.color);
      m.metalness = snap.metalness;
      m.roughness = snap.roughness;
      if ('clearcoat' in m) {
        const phys = m as THREE.MeshPhysicalMaterial;
        phys.clearcoat = snap.clearcoat;
        phys.clearcoatRoughness = snap.clearcoatRoughness;
      }
      m.needsUpdate = true;
    }
    const defCode = this.activeCar.defaultColor || '089';
    const defPaint =
      this.availablePaints.find((p) => p.code === defCode) ?? this.availablePaints[0];
    this.paintFinish = 'gloss';
    this.twoToneRoof = Boolean(defPaint?.twoToneRoof);
    this.paintCode = defPaint?.code ?? defCode;
    this.paintLabel = `${this.paintCode} · ${defPaint?.name ?? 'Mặc định'} (Mặc định)`;
    this.requestRender(4);
    this.emitUi();
    this.callbacks.onToast?.('Đã khôi phục màu sơn mặc định');
  }

  public setPanelOpen(key: ShowroomPanelKey, open: boolean, silent = false) {
    const panel = this.rig?.panels[key];
    if (!panel) return;
    const target = open ? 1 : 0;
    if (panel.openTarget === target) return;

    if (open && this.explodeTarget > 0.02) {
      this.setExplodeTarget(0, true);
    }
    panel.openTarget = target;
    if (!silent) this.soundSynth.playLatch(open);
    this.requestRender(8, true);
    this.emitUi();
  }

  public togglePanel(key: ShowroomPanelKey) {
    const panel = this.rig?.panels[key];
    if (!panel) return;
    this.setPanelOpen(key, panel.openTarget < 0.5);
  }

  public openAllPanels(silent = false) {
    if (!this.rig) return;
    this.clearStaggerTimers();
    if (this.explodeTarget > 0.02) this.setExplodeTarget(0, true);
    const seq: ShowroomPanelKey[] = [
      'hood',
      'doorFL',
      'doorFR',
      'doorRL',
      'doorRR',
      'sunroof',
      'trunk',
    ].filter((key) => Boolean(this.rig?.panels[key as ShowroomPanelKey])) as ShowroomPanelKey[];
    seq.forEach((key, idx) => {
      const id = window.setTimeout(
        () => this.setPanelOpen(key, true, silent || idx > 2),
        idx * 115,
      );
      this.staggerTimers.push(id);
    });
    if (!silent) {
      if (seq.length === 1 && seq[0] === 'hood') {
        this.callbacks.onToast?.('Đang mở nắp ca-pô');
      } else if (this.rig.capabilities.isPickup && !this.rig.capabilities.nativeDoors) {
        this.callbacks.onToast?.('Đang mở nắp ca-pô & bửng thùng sau');
      } else {
        this.callbacks.onToast?.('Đang mở toàn bộ cửa, ca-pô & cốp xe');
      }
    }
  }

  public closeAllPanels(silent = false) {
    if (!this.rig) return;
    this.clearStaggerTimers();
    const seq: ShowroomPanelKey[] = [
      'trunk',
      'sunroof',
      'doorRL',
      'doorRR',
      'doorFL',
      'doorFR',
      'hood',
    ].filter((key) => Boolean(this.rig?.panels[key as ShowroomPanelKey])) as ShowroomPanelKey[];
    seq.forEach((key, idx) => {
      const id = window.setTimeout(
        () => this.setPanelOpen(key, false, silent || idx > 2),
        idx * 75,
      );
      this.staggerTimers.push(id);
    });
    if (!silent) {
      this.callbacks.onToast?.(
        seq.length === 1 && seq[0] === 'hood' ? 'Đang đóng nắp ca-pô' : 'Đang đóng tất cả cửa xe',
      );
    }
  }

  public toggleDrl() {
    this.lights.drl = !this.lights.drl;
    this.syncBloomState();
    this.requestRender(6);
    this.emitUi();
  }

  public cycleHeadlights() {
    this.lights.headMode = ((this.lights.headMode + 1) % 3) as 0 | 1 | 2;
    this.syncBloomState();
    this.requestRender(12);
    this.emitUi();
    this.callbacks.onToast?.(
      this.lights.headMode === 0
        ? 'Đã tắt đèn pha'
        : this.lights.headMode === 1
          ? 'Đang bật đèn Cos'
          : 'Đang bật đèn Pha (Chiếu xa)',
    );
  }

  public toggleBrakeLight() {
    this.lights.brake = !this.lights.brake;
    this.syncBloomState();
    this.requestRender(12);
    this.emitUi();
  }

  public toggleCabinLight() {
    this.lights.cabin = !this.lights.cabin;
    this.requestRender(10);
    this.emitUi();
  }

  public toggleTurnSignal(mode: Exclude<ShowroomTurnMode, 'off'>) {
    this.lights.turnMode = this.lights.turnMode === mode ? 'off' : mode;
    this.syncBloomState();
    this.requestRender(10);
    this.emitUi();
  }

  public triggerWelcomeLightShow() {
    this.lights.welcomeTimer = 0;
    this.soundSynth.playWelcomeChime();
    this.syncBloomState();
    this.requestRender(16);
    this.callbacks.onToast?.('Kích hoạt hiệu ứng đèn chào mừng');
  }

  public setSpeedKmh(speed: number) {
    this.drive.speedTargetKmh = speed;
    if (speed !== 0 && this.lights.brake) {
      this.lights.brake = false;
      this.syncBloomState();
    }
    this.requestRender(10, true);
    this.emitUi();
  }

  public setSteerDeg(deg: number) {
    this.drive.steerTargetDeg = THREE.MathUtils.clamp(deg, -30, 30);
    this.requestRender(10, true);
    this.emitUi();
  }

  public setSoundEnabled(enabled: boolean) {
    this.soundEnabled = enabled;
    this.soundSynth.setEnabled(enabled);
    this.emitUi();
    this.callbacks.onToast?.(enabled ? 'Đã bật âm thanh mô phỏng' : 'Đã tắt âm thanh mô phỏng');
  }

  public resetDrive() {
    this.drive.speedTargetKmh = 0;
    this.drive.steerTargetDeg = 0;
    this.requestRender(12, true);
    this.emitUi();
    this.callbacks.onToast?.('Đã dừng xe và cân bằng vô-lăng');
  }

  public applyEnvironment(key: ShowroomEnvId, silentUi = false) {
    this.activeEnv = key;
    const p = SHOWROOM_ENVS[key] ?? SHOWROOM_ENVS.bright;
    if (this.scene) {
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.setHex(p.bg);
      }
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.setHex(p.fog);
      }
      this.scene.environmentIntensity = p.envInt;
    }
    if (this.floorMat) {
      this.floorMat.color.setHex(p.floor);
      this.floorMat.roughness = p.floorRough;
    }
    if (this.ringMat) {
      this.ringMat.color.setHex(p.ringColor);
      this.ringMat.opacity = p.ringOpacity;
    }
    this.roadDashMat?.color.setHex(p.roadDashColor);
    if (this.keyLight) {
      this.keyLight.color.setHex(p.keyColor);
      this.keyLight.intensity = p.keyInt;
    }
    if (this.fillLight) {
      this.fillLight.color.setHex(p.fillColor);
      this.fillLight.intensity = p.fillInt;
    }
    if (this.rimLight) {
      this.rimLight.color.setHex(p.rimColor);
      this.rimLight.intensity = p.rimInt;
    }
    if (this.hemiLight) {
      this.hemiLight.color.setHex(p.hemiSky);
      this.hemiLight.groundColor.setHex(p.hemiGround);
      this.hemiLight.intensity = p.hemiInt;
    }
    if (this.renderer) {
      this.renderer.toneMappingExposure = p.exposure;
    }
    this.syncBloomState();
    this.requestRender(6, true);
    if (!silentUi) this.emitUi();
  }

  public setExplodeTarget(val01: number, animated = true) {
    const clamped = THREE.MathUtils.clamp(val01, 0, 1);
    if (clamped > 0.02) {
      this.closeAllPanels(true);
      this.drive.speedTargetKmh = 0;
    }
    this.explodeTarget = clamped;
    this.explodePlaying = animated;
    this.requestRender(12, true);
    this.emitUi();
  }

  public toggleExplodeView() {
    const next = this.explodeTarget > 0.45 ? 0 : 1;
    this.setExplodeTarget(next, true);
    if (next > 0.5 && this.camera && this.controls) {
      const s = this.modelSize;
      const f = this.frontDirZ;
      this.controls.maxPolarAngle = Math.PI * 0.492;
      this.camera.fov = 38;
      this.camera.updateProjectionMatrix();
      this.camAnim = {
        startPos: this.camera.position.clone(),
        endPos: new THREE.Vector3(s.x * 2.4, s.y * 1.62, f * s.z * 1.36),
        startTgt: this.controls.target.clone(),
        endTgt: new THREE.Vector3(0, s.y * 0.72, 0),
        t: 0,
        dur: 0.85,
      };
      this.callbacks.onToast?.('Đang tách kết cấu 3D tổng thể…');
    } else {
      this.jumpToCameraPreset('hero');
      this.callbacks.onToast?.('Đang lắp lại nguyên xe…');
    }
  }

  public setAutoRotate(enabled: boolean) {
    if (!this.controls) return;
    if (enabled && this.tour.active) this.stopTour(true);
    this.controls.autoRotate = enabled;
    this.requestRender(6);
    this.emitUi();
  }

  public jumpToCameraPreset(preset: ShowroomCameraPresetId, instant = false) {
    if (!this.camera || !this.controls) return;
    if (this.tour.active) this.stopTour(true);
    this.activeCamPreset = preset;
    const v = this.getCameraPresetVectors(preset);
    this.controls.maxPolarAngle = v.maxPolar;

    if (preset === 'engine' && this.rig?.panels.hood) {
      this.setPanelOpen('hood', true);
    } else if (preset === 'trunk' && this.rig?.panels.trunk) {
      this.setPanelOpen('trunk', true);
    }

    this.camera.fov = v.fov;
    this.camera.updateProjectionMatrix();

    if (instant) {
      this.camera.position.copy(v.pos);
      this.controls.target.copy(v.tgt);
      this.controls.update();
      this.camAnim = null;
    } else {
      this.camAnim = {
        startPos: this.camera.position.clone(),
        endPos: v.pos.clone(),
        startTgt: this.controls.target.clone(),
        endTgt: v.tgt.clone(),
        t: 0,
        dur: 0.7,
      };
    }

    this.requestRender(10);
    this.emitUi();
  }

  public captureScreenshot() {
    if (!this.renderer || !this.scene || !this.camera) return;
    this.renderer.render(this.scene, this.camera);
    const link = document.createElement('a');
    link.download = `mekong-auto-${this.activeCar.modelCode}-${this.paintCode}.png`;
    link.href = this.renderer.domElement.toDataURL('image/png');
    link.click();
    this.callbacks.onToast?.('Đã lưu ảnh xe sắc nét (PNG)');
  }

  public startTour(id: ShowroomTourId) {
    if (!this.modelRoot || !this.camera || !this.controls) return;
    this.stopTour(true);
    this.camAnim = null;
    this.controls.autoRotate = false;

    const { title, duration, spec } = this.buildTourSpec(id);
    const T = this.tour;
    T.active = true;
    T.paused = false;
    T.id = id;
    T.title = title;
    T.duration = duration;
    T.elapsed = 0;
    T.posCurve = spec.posCurve;
    T.tgtCurve = spec.tgtCurve;
    T.fovKeys = spec.fovKeys;
    T.events = spec.events;
    T.firedEvents = new Set();
    T.prevEnv = null;
    T.lastProgressEmitSec = -1;

    this.controls.maxPolarAngle = Math.PI * 0.85;
    spec.onEnter?.();

    this.camera.position.copy(T.posCurve.getPoint(0));
    this.controls.target.copy(T.tgtCurve.getPoint(0));
    this.controls.update();

    this.requestRender(12, true);
    this.emitUi();
    this.callbacks.onTourProgress?.(0, `00:00 / ${formatSec(T.duration)}`);
    this.callbacks.onToast?.(`Đang phát Tour 360°: ${title}`);
  }

  public togglePauseTour() {
    if (!this.tour.active) return;
    this.tour.paused = !this.tour.paused;
    this.requestRender(4);
    this.emitUi();
  }

  public stopTour(silent = false) {
    const T = this.tour;
    if (!T.active) return;
    this.clearStaggerTimers();
    const restoreEnv = T.prevEnv;
    const wasNight = T.id === 'nightCruise';
    T.active = false;
    T.paused = false;
    T.id = null;
    T.prevEnv = null;

    if (restoreEnv && restoreEnv !== this.activeEnv) {
      this.applyEnvironment(restoreEnv, true);
    }
    if (wasNight) {
      this.drive.speedTargetKmh = 0;
      this.lights.brake = false;
    }
    if (this.controls) {
      this.controls.maxPolarAngle = Math.PI * 0.492;
    }
    this.syncBloomState();
    this.requestRender(8, true);
    this.emitUi();
    if (!silent) this.callbacks.onToast?.('Đã dừng tham quan tự động');
  }

  // ==========================================================================
  // INTERNAL CAMERA, TOUR, LIGHTING & LOOP
  // ==========================================================================
  private getCameraPresetVectors(preset: ShowroomCameraPresetId) {
    const s = this.modelSize;
    const f = this.frontDirZ;
    const maxD = Math.max(s.x, s.y, s.z);
    const aspect = this.camera ? this.camera.aspect : 16 / 9;
    const isInteriorPreset = preset === 'cockpit' || preset === 'rearCabin';
    const portraitScale =
      !isInteriorPreset && aspect < 1.1
        ? THREE.MathUtils.clamp(1.22 / Math.max(0.45, aspect), 1.0, 2.05)
        : 1;

    const frame = (pos: THREE.Vector3, tgt: THREE.Vector3, fov: number, maxPolar: number) => {
      if (portraitScale > 1.001) {
        pos.sub(tgt).multiplyScalar(portraitScale).add(tgt);
      }
      return { pos, tgt, fov, maxPolar };
    };

    switch (preset) {
      case 'hero':
        return frame(
          new THREE.Vector3(s.x * 2.02, s.y * 1.18, f * s.z * 1.18),
          new THREE.Vector3(0, s.y * 0.42, 0),
          36,
          Math.PI * 0.492,
        );
      case 'front':
        return frame(
          new THREE.Vector3(0, s.y * 0.56, f * s.z * 1.28),
          new THREE.Vector3(0, s.y * 0.44, f * s.z * 0.22),
          34,
          Math.PI * 0.492,
        );
      case 'side':
        return frame(
          new THREE.Vector3(maxD * 1.44, s.y * 0.56, 0),
          new THREE.Vector3(0, s.y * 0.44, 0),
          32,
          Math.PI * 0.492,
        );
      case 'rear':
        return frame(
          new THREE.Vector3(0, s.y * 0.6, -f * s.z * 1.28),
          new THREE.Vector3(0, s.y * 0.46, -f * s.z * 0.22),
          34,
          Math.PI * 0.492,
        );
      case 'top':
        return frame(
          new THREE.Vector3(0.01, maxD * 1.32, f * 0.15),
          new THREE.Vector3(0, s.y * 0.45, 0),
          36,
          Math.PI * 0.492,
        );
      case 'cockpit':
        return frame(
          new THREE.Vector3(-0.08, s.y * 0.74, -f * s.z * 0.04),
          new THREE.Vector3(0.14, s.y * 0.6, f * s.z * 0.24),
          58,
          Math.PI * 0.85,
        );
      case 'rearCabin':
        return frame(
          new THREE.Vector3(0.1, s.y * 0.76, f * s.z * 0.12),
          new THREE.Vector3(0, s.y * 0.54, -f * s.z * 0.24),
          56,
          Math.PI * 0.85,
        );
      case 'engine':
        return frame(
          new THREE.Vector3(s.x * 0.78, s.y * 1.34, f * s.z * 0.78),
          new THREE.Vector3(0, s.y * 0.44, f * s.z * 0.34),
          40,
          Math.PI * 0.65,
        );
      case 'trunk':
        return frame(
          new THREE.Vector3(-s.x * 0.68, s.y * 1.24, -f * s.z * 0.86),
          new THREE.Vector3(0, s.y * 0.48, -f * s.z * 0.33),
          42,
          Math.PI * 0.65,
        );
      case 'wheel':
        return frame(
          new THREE.Vector3(s.x * 1.06, s.y * 0.32, f * s.z * 0.44),
          new THREE.Vector3(s.x * 0.42, s.y * 0.24, f * s.z * 0.28),
          35,
          Math.PI * 0.492,
        );
      default:
        return frame(
          new THREE.Vector3(3.8, 1.8, 4.4),
          this.modelCenter.clone(),
          36,
          Math.PI * 0.492,
        );
    }
  }

  private buildTourSpec(id: ShowroomTourId): { title: string; duration: number; spec: TourSpec } {
    const s = this.modelSize;
    const f = this.frontDirZ;

    if (id === 'reveal') {
      return {
        title: 'Giới thiệu tổng thể',
        duration: 18,
        spec: {
          posCurve: new THREE.CatmullRomCurve3(
            [
              new THREE.Vector3(0.15, s.y * 0.44, f * s.z * 1.32),
              new THREE.Vector3(s.x * 1.45, s.y * 0.58, f * s.z * 1.02),
              new THREE.Vector3(s.x * 1.85, s.y * 0.92, f * s.z * 0.12),
              new THREE.Vector3(s.x * 1.78, s.y * 1.42, -f * s.z * 0.78),
              new THREE.Vector3(-s.x * 0.55, s.y * 1.58, -f * s.z * 1.15),
              new THREE.Vector3(-s.x * 1.55, s.y * 1.35, f * s.z * 0.48),
              new THREE.Vector3(s.x * 0.85, s.y * 1.34, f * s.z * 0.88),
              new THREE.Vector3(s.x * 1.65, s.y * 1.1, f * s.z * 0.96),
            ],
            false,
            'centripetal',
          ),
          tgtCurve: new THREE.CatmullRomCurve3(
            [
              new THREE.Vector3(0, s.y * 0.42, f * s.z * 0.36),
              new THREE.Vector3(0, s.y * 0.45, f * s.z * 0.12),
              new THREE.Vector3(0, s.y * 0.48, 0),
              new THREE.Vector3(0, s.y * 0.46, -f * s.z * 0.12),
              new THREE.Vector3(0, s.y * 0.48, -f * s.z * 0.2),
              new THREE.Vector3(0, s.y * 0.48, f * s.z * 0.18),
              new THREE.Vector3(0, s.y * 0.46, f * s.z * 0.3),
              new THREE.Vector3(0, s.y * 0.44, 0),
            ],
            false,
            'centripetal',
          ),
          fovKeys: [
            [0, 32],
            [0.35, 36],
            [0.72, 40],
            [1, 36],
          ],
          onEnter: () => {
            if (this.explodeTarget > 0) this.setExplodeTarget(0, true);
            this.closeAllPanels(true);
            this.lights.drl = true;
            this.lights.headMode = 1;
            this.lights.cabin = true;
            this.syncBloomState();
            this.emitUi();
          },
          events: [
            { at: 0.08, run: () => this.triggerWelcomeLightShow() },
            {
              at: 0.24,
              run: () => {
                this.setPanelOpen('doorFL', true, true);
                this.setPanelOpen('doorRL', true, true);
              },
            },
            { at: 0.36, run: () => this.setPanelOpen('trunk', true, true) },
            {
              at: 0.52,
              run: () => {
                this.setPanelOpen('doorFR', true, true);
                this.setPanelOpen('doorRR', true, true);
              },
            },
            { at: 0.64, run: () => this.setPanelOpen('hood', true, true) },
            { at: 0.86, run: () => this.closeAllPanels(true) },
          ],
        },
      };
    }

    if (id === 'interiorTour') {
      return {
        title: 'Nội thất & Khoang máy',
        duration: 18,
        spec: {
          posCurve: new THREE.CatmullRomCurve3(
            [
              new THREE.Vector3(s.x * 1.5, s.y * 0.88, f * s.z * 0.28),
              new THREE.Vector3(s.x * 0.78, s.y * 0.78, -f * s.z * 0.05),
              new THREE.Vector3(-0.04, s.y * 0.75, -f * s.z * 0.06),
              new THREE.Vector3(0.05, s.y * 0.74, f * s.z * 0.02),
              new THREE.Vector3(s.x * 1.15, s.y * 1.15, f * s.z * 0.52),
              new THREE.Vector3(s.x * 0.65, s.y * 1.32, f * s.z * 0.72),
              new THREE.Vector3(-s.x * 0.75, s.y * 1.25, f * s.z * 0.62),
              new THREE.Vector3(-s.x * 1.15, s.y * 1.15, -f * s.z * 0.92),
              new THREE.Vector3(s.x * 1.55, s.y * 1.08, f * s.z * 0.92),
            ],
            false,
            'centripetal',
          ),
          tgtCurve: new THREE.CatmullRomCurve3(
            [
              new THREE.Vector3(0.22, s.y * 0.6, f * s.z * 0.14),
              new THREE.Vector3(0.18, s.y * 0.6, f * s.z * 0.22),
              new THREE.Vector3(0.14, s.y * 0.6, f * s.z * 0.28),
              new THREE.Vector3(-0.08, s.y * 0.56, f * s.z * 0.24),
              new THREE.Vector3(0, s.y * 0.52, f * s.z * 0.3),
              new THREE.Vector3(0, s.y * 0.44, f * s.z * 0.35),
              new THREE.Vector3(0, s.y * 0.44, f * s.z * 0.34),
              new THREE.Vector3(0, s.y * 0.48, -f * s.z * 0.32),
              new THREE.Vector3(0, s.y * 0.44, 0),
            ],
            false,
            'centripetal',
          ),
          fovKeys: [
            [0, 36],
            [0.22, 56],
            [0.44, 56],
            [0.6, 40],
            [1, 36],
          ],
          onEnter: () => {
            if (this.explodeTarget > 0) this.setExplodeTarget(0, true);
            this.closeAllPanels(true);
            this.lights.cabin = true;
            this.emitUi();
          },
          events: [
            { at: 0.03, run: () => this.setPanelOpen('doorFL', true, true) },
            { at: 0.22, run: () => this.setSteerDeg(22) },
            { at: 0.34, run: () => this.setSteerDeg(-18) },
            { at: 0.44, run: () => this.setSteerDeg(0) },
            {
              at: 0.5,
              run: () => {
                this.setPanelOpen('doorFL', false, true);
                this.setPanelOpen('hood', true, true);
              },
            },
            {
              at: 0.72,
              run: () => {
                this.setPanelOpen('hood', false, true);
                this.setPanelOpen('trunk', true, true);
              },
            },
            { at: 0.9, run: () => this.setPanelOpen('trunk', false, true) },
          ],
        },
      };
    }

    if (id === 'nightCruise') {
      return {
        title: 'Chạy thử ban đêm',
        duration: 16,
        spec: {
          posCurve: new THREE.CatmullRomCurve3(
            [
              new THREE.Vector3(-s.x * 1.55, s.y * 0.48, -f * s.z * 1.05),
              new THREE.Vector3(-s.x * 1.68, s.y * 0.38, -f * s.z * 0.15),
              new THREE.Vector3(-s.x * 1.48, s.y * 0.34, f * s.z * 0.62),
              new THREE.Vector3(-s.x * 0.95, s.y * 0.52, f * s.z * 1.28),
              new THREE.Vector3(s.x * 1.15, s.y * 0.62, f * s.z * 1.22),
              new THREE.Vector3(s.x * 1.82, s.y * 0.88, f * s.z * 0.42),
              new THREE.Vector3(s.x * 1.65, s.y * 1.05, f * s.z * 0.96),
            ],
            false,
            'centripetal',
          ),
          tgtCurve: new THREE.CatmullRomCurve3(
            [
              new THREE.Vector3(0, s.y * 0.44, -f * s.z * 0.18),
              new THREE.Vector3(-s.x * 0.25, s.y * 0.28, f * s.z * 0.22),
              new THREE.Vector3(0, s.y * 0.36, f * s.z * 0.25),
              new THREE.Vector3(0, s.y * 0.4, f * s.z * 0.35),
              new THREE.Vector3(0, s.y * 0.44, f * s.z * 0.12),
              new THREE.Vector3(0, s.y * 0.46, 0),
              new THREE.Vector3(0, s.y * 0.44, 0),
            ],
            false,
            'centripetal',
          ),
          fovKeys: [
            [0, 34],
            [0.45, 30],
            [0.8, 36],
            [1, 36],
          ],
          onEnter: () => {
            this.tour.prevEnv = this.activeEnv;
            this.applyEnvironment('night', true);
            if (this.explodeTarget > 0) this.setExplodeTarget(0, true);
            this.closeAllPanels(true);
            this.lights.drl = true;
            this.lights.headMode = 2;
            this.lights.cabin = true;
            this.lights.brake = false;
            this.drive.speedTargetKmh = 60;
            this.syncBloomState();
            this.emitUi();
          },
          events: [
            {
              at: 0.78,
              run: () => {
                this.lights.brake = true;
                this.drive.speedTargetKmh = 0;
                this.syncBloomState();
                this.emitUi();
              },
            },
            {
              at: 0.94,
              run: () => {
                this.lights.brake = false;
                this.lights.headMode = 1;
                this.syncBloomState();
                this.emitUi();
              },
            },
          ],
        },
      };
    }

    const rX = s.x * 2.5;
    const rZ = s.z * 1.4;
    const pts: THREE.Vector3[] = [];
    const tgts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.65;
      pts.push(
        new THREE.Vector3(
          Math.sin(a) * rX,
          s.y * (1.34 + 0.4 * Math.sin((i / 8) * Math.PI)),
          Math.cos(a) * rZ * f,
        ),
      );
      tgts.push(new THREE.Vector3(0, s.y * 0.68, 0));
    }
    return {
      title: 'Khám phá kết cấu 3D',
      duration: 15,
      spec: {
        posCurve: new THREE.CatmullRomCurve3(pts, false, 'centripetal'),
        tgtCurve: new THREE.CatmullRomCurve3(tgts, false, 'centripetal'),
        fovKeys: [
          [0, 36],
          [0.2, 40],
          [0.85, 40],
          [1, 36],
        ],
        onEnter: () => {
          this.closeAllPanels(true);
        },
        events: [
          { at: 0.06, run: () => this.setExplodeTarget(1, true) },
          { at: 0.8, run: () => this.setExplodeTarget(0, true) },
        ],
      },
    };
  }

  private syncBloomState() {
    if (!this.renderer || !this.bloomPass) return;
    const env = SHOWROOM_ENVS[this.activeEnv] ?? SHOWROOM_ENVS.bright;
    const L = this.lights;
    const wantBloom = Boolean(
      env.allowBloom &&
        (L.headMode > 0 || L.brake || L.turnMode !== 'off' || L.welcomeTimer >= 0),
    );
    if (wantBloom !== this.bloomActive && typeof this.renderer.setEffects === 'function') {
      this.bloomActive = wantBloom;
      const effects = (
        this.bloomActive ? [this.bloomPass] : []
      ) as unknown as Parameters<THREE.WebGLRenderer['setEffects']>[0];
      this.renderer.setEffects(effects);
    }
  }

  private applyExplodeAmount(t: number) {
    const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    for (const p of this.parts) {
      if (p.panelKey && this.rig) {
        const panel = this.rig.panels[p.panelKey];
        if (panel) {
          p.obj.position.copy(panel.basePos);
          if (panel.mode === 'slide' && panel.slideVec && panel.openCurrent > 0.0005) {
            p.obj.position.addScaledVector(panel.slideVec, panel.openCurrent);
          }
          p.obj.position.addScaledVector(p.explodeVec, eased);
          continue;
        }
      }
      p.obj.position.copy(p.origPos).addScaledVector(p.explodeVec, eased);
    }
  }

  private updateAutomotiveLighting(dt: number, elapsed: number): boolean {
    const rig = this.rig;
    if (!rig) return false;
    const L = this.lights;
    const envPreset = SHOWROOM_ENVS[this.activeEnv] ?? SHOWROOM_ENVS.bright;

    let drlT = L.drl ? 1 : 0;
    let headT = L.headMode === 2 ? 1.0 : L.headMode === 1 ? 0.55 : 0;
    const brakeT = L.brake ? 1 : 0;
    let cabinT = L.cabin ? 1 : 0;
    let turnModeEff: ShowroomTurnMode = L.turnMode;
    let active = false;

    if (L.welcomeTimer >= 0) {
      active = true;
      L.welcomeTimer += dt;
      const wt = L.welcomeTimer;
      if (wt < 1.35) {
        turnModeEff = 'hazard';
        drlT = Math.min(1, wt / 0.8);
        headT = 0;
      } else if (wt < 2.6) {
        turnModeEff = 'off';
        drlT = 1;
        headT = Math.min(0.65, (wt - 1.35) * 0.7);
        cabinT = 1;
      } else if (wt < 3.4) {
        drlT = 1;
        headT = 0.55;
        cabinT = 1;
      } else {
        L.welcomeTimer = -1;
        L.drl = true;
        if (L.headMode === 0) L.headMode = 1;
        L.cabin = true;
        this.syncBloomState();
        this.emitUi();
      }
    }

    const prevHead = L.headCurrent;
    const prevBrake = L.brakeCurrent;
    const prevTurnL = L.turnLCurrent;
    const prevTurnR = L.turnRCurrent;

    L.headCurrent = THREE.MathUtils.damp(L.headCurrent, headT, 6.5, dt);
    if (Math.abs(L.headCurrent - headT) < 0.001) L.headCurrent = headT;

    L.brakeCurrent = THREE.MathUtils.damp(L.brakeCurrent, brakeT, 12.0, dt);
    if (Math.abs(L.brakeCurrent - brakeT) < 0.001) L.brakeCurrent = brakeT;

    const blinkHigh = Math.sin(elapsed * Math.PI * 2 * 1.4) > 0;
    if (turnModeEff !== 'off') {
      active = true;
      if (blinkHigh !== L.prevBlinkHigh) {
        this.soundSynth.playRelayTick(blinkHigh);
      }
    }
    L.prevBlinkHigh = blinkHigh;

    const targetTurnL = (turnModeEff === 'left' || turnModeEff === 'hazard') && blinkHigh ? 1 : 0;
    const targetTurnR = (turnModeEff === 'right' || turnModeEff === 'hazard') && blinkHigh ? 1 : 0;
    L.turnLCurrent = THREE.MathUtils.damp(L.turnLCurrent, targetTurnL, 18.0, dt);
    if (Math.abs(L.turnLCurrent - targetTurnL) < 0.001) L.turnLCurrent = targetTurnL;
    L.turnRCurrent = THREE.MathUtils.damp(L.turnRCurrent, targetTurnR, 18.0, dt);
    if (Math.abs(L.turnRCurrent - targetTurnR) < 0.001) L.turnRCurrent = targetTurnR;

    if (
      Math.abs(L.headCurrent - prevHead) > 0.0005 ||
      Math.abs(L.brakeCurrent - prevBrake) > 0.0005 ||
      Math.abs(L.turnLCurrent - prevTurnL) > 0.0005 ||
      Math.abs(L.turnRCurrent - prevTurnR) > 0.0005
    ) {
      active = true;
    }

    const lm = rig.lightMats;
    for (const item of lm.drl) {
      const on = drlT > 0.05 || L.headCurrent > 0.05;
      const orig = item.mat.userData._lightOrig as { emissive: THREE.Color; intensity: number };
      item.mat.emissive.copy(on ? item.defaultEmissive : orig.emissive);
      item.mat.emissiveIntensity = on
        ? (1.8 + L.headCurrent * 1.4) * Math.max(drlT, L.headCurrent)
        : 0.05;
    }
    for (const item of lm.head) {
      const level = Math.max(L.headCurrent, drlT * 0.25);
      const orig = item.mat.userData._lightOrig as { emissive: THREE.Color; intensity: number };
      if (level > 0.02) {
        item.mat.emissive.copy(item.defaultEmissive);
        item.mat.emissiveIntensity = 0.4 + level * 3.2;
      } else {
        item.mat.emissive.copy(orig.emissive);
        item.mat.emissiveIntensity = 0.06;
      }
    }
    for (const item of lm.tail) {
      const tailBase = L.headCurrent > 0.05 || drlT > 0.5 ? 0.85 : 0.08;
      item.mat.emissive.copy(item.defaultEmissive);
      item.mat.emissiveIntensity = tailBase + L.brakeCurrent * 3.1;
    }
    for (const item of lm.turnL) {
      item.mat.emissive.copy(item.defaultEmissive);
      item.mat.emissiveIntensity = 0.05 + L.turnLCurrent * 3.4;
    }
    for (const item of lm.turnR) {
      item.mat.emissive.copy(item.defaultEmissive);
      item.mat.emissiveIntensity = 0.05 + L.turnRCurrent * 3.4;
    }
    for (const item of lm.cabin) {
      const orig = item.mat.userData._lightOrig as { emissive: THREE.Color; intensity: number };
      item.mat.emissiveIntensity = cabinT > 0.5 ? Math.max(1.1, orig.intensity * 1.15) : 0.06;
    }

    if (this.cabinLight) {
      const targetCabin = cabinT > 0.5 ? 1.8 : 0.22;
      const nextCabin = THREE.MathUtils.damp(this.cabinLight.intensity, targetCabin, 6.0, dt);
      if (Math.abs(nextCabin - targetCabin) > 0.004) active = true;
      this.cabinLight.intensity = Math.abs(nextCabin - targetCabin) < 0.004 ? targetCabin : nextCabin;
    }

    const dl = rig.dynamicLights;
    if (dl) {
      const spotCandela =
        L.headCurrent > 0.01 ? L.headCurrent * 90 * (0.62 + envPreset.beamScale * 0.42) : 0;
      dl.spotL.intensity = spotCandela;
      dl.spotR.intensity = spotCandela;
      const coneAngle = THREE.MathUtils.lerp(Math.PI * 0.21, Math.PI * 0.27, L.headCurrent);
      dl.spotL.angle = coneAngle;
      dl.spotR.angle = coneAngle;

      const beamOp = L.headCurrent * 0.36 * envPreset.beamScale;
      dl.beamMat.uniforms.uOpacity.value = beamOp;
      const showBeams = beamOp > 0.014 && this.explodeCurrent < 0.08;
      dl.beamL.visible = showBeams;
      dl.beamR.visible = showBeams;

      const tailPower = (L.headCurrent > 0.05 ? 1.0 : 0) + L.brakeCurrent * 4.2;
      dl.tailL.intensity = tailPower;
      dl.tailR.intensity = tailPower;

      dl.turnL.intensity = L.turnLCurrent * 2.4;
      dl.turnR.intensity = L.turnRCurrent * 2.4;
    }

    return active;
  }

  private updateDriveAndArticulation(dt: number, elapsed: number): {
    moved: boolean;
    shadowDirty: boolean;
  } {
    const rig = this.rig;
    if (!rig) return { moved: false, shadowDirty: false };

    let moved = false;
    let shadowDirty = false;

    for (const key of Object.keys(rig.panels) as ShowroomPanelKey[]) {
      const p = rig.panels[key];
      if (!p) continue;
      if (Math.abs(p.openTarget - p.openCurrent) > 0.0004) {
        p.openCurrent = THREE.MathUtils.damp(p.openCurrent, p.openTarget, 5.4, dt);
        if (Math.abs(p.openTarget - p.openCurrent) < 0.0008) p.openCurrent = p.openTarget;
        if (p.mode === 'slide' && p.slideVec) {
          p.pivot.position.copy(p.basePos).addScaledVector(p.slideVec, p.openCurrent);
        } else {
          p.pivot.rotation[p.axis] = p.maxAngle * p.openCurrent;
        }
        moved = true;
        shadowDirty = true;
      }
    }

    const D = this.drive;
    const effectiveTargetKmh = this.lights.brake ? 0 : D.speedTargetKmh;
    const accelLambda = this.lights.brake ? 6.5 : 2.8;
    const prevSpeed = D.speedCurrentKmh;
    D.speedCurrentKmh = THREE.MathUtils.damp(D.speedCurrentKmh, effectiveTargetKmh, accelLambda, dt);
    if (Math.abs(D.speedCurrentKmh) < 0.05 && effectiveTargetKmh === 0) D.speedCurrentKmh = 0;

    const speedMs = D.speedCurrentKmh / 3.6;
    this.soundSynth.updateEngine(D.speedCurrentKmh);

    const targetSteerRad = THREE.MathUtils.degToRad(D.steerTargetDeg);
    const prevSteer = D.steerCurrentRad;
    D.steerCurrentRad = THREE.MathUtils.damp(D.steerCurrentRad, targetSteerRad, 6.5, dt);
    if (Math.abs(D.steerCurrentRad - targetSteerRad) < 0.0004) D.steerCurrentRad = targetSteerRad;
    if (Math.abs(D.steerCurrentRad - prevSteer) > 0.0002) {
      moved = true;
      shadowDirty = true;
    }

    for (const wKey of ['FL', 'FR', 'RL', 'RR'] as const) {
      const w = rig.wheels[wKey];
      if (!w) continue;
      if (w.isFront) {
        // +steerDeg (Right) rotates front wheels toward -X (Right) around +Y
        w.steerPivot.rotation.y = -D.steerCurrentRad * this.frontDirZ;
      }
      if (Math.abs(speedMs) > 0.002) {
        w.spinPivot.rotation.x += (speedMs / w.radius) * dt * this.frontDirZ;
        moved = true;
        shadowDirty = true;
      }
    }

    if (rig.steering) {
      // +steerDeg (Right) rotates steering wheel clockwise from driver's POV
      this.tmpSteerQuat.setFromAxisAngle(
        rig.steering.axis,
        D.steerCurrentRad * 11.0 * this.frontDirZ,
      );
      rig.steering.pivot.quaternion.copy(rig.steering.baseQuat).multiply(this.tmpSteerQuat);
    }

    if (this.roadDashMat && this.roadDashesGroup) {
      const moving = Math.abs(speedMs) > 0.15 && this.explodeCurrent < 0.05;
      const targetDashOp = moving ? 0.36 : 0;
      const prevOp = this.roadDashMat.opacity;
      this.roadDashMat.opacity = THREE.MathUtils.damp(this.roadDashMat.opacity, targetDashOp, 5.0, dt);
      if (Math.abs(this.roadDashMat.opacity - targetDashOp) < 0.002) {
        this.roadDashMat.opacity = targetDashOp;
      }
      if (Math.abs(this.roadDashMat.opacity - prevOp) > 0.0005) moved = true;
      if (this.roadDashMat.opacity > 0.005) {
        const spacing = 2.2;
        D.roadScrollZ =
          (((D.roadScrollZ - speedMs * dt * this.frontDirZ) % spacing) + spacing) % spacing;
        this.roadDashesGroup.position.z = D.roadScrollZ;
        moved = true;
      }
    }

    if (rig.bodyRoot) {
      const speedNorm = Math.min(1, Math.abs(D.speedCurrentKmh) / 100);
      const roadBob =
        speedNorm > 0.02 && this.explodeCurrent < 0.05
          ? Math.sin(elapsed * 13.5) * 0.0028 * speedNorm
          : 0;
      rig.bodyRoot.position.y = roadBob;

      const accelKmhS = dt > 0.0001 ? (D.speedCurrentKmh - prevSpeed) / dt : 0;
      const targetPitch =
        THREE.MathUtils.clamp(-accelKmhS * 0.00034, -0.02, 0.02) * this.frontDirZ;
      const prevPitch = D.bodyPitchCurrent;
      D.bodyPitchCurrent = THREE.MathUtils.damp(D.bodyPitchCurrent, targetPitch, 6.5, dt);
      if (Math.abs(D.bodyPitchCurrent - targetPitch) < 0.0001) D.bodyPitchCurrent = targetPitch;
      if (Math.abs(D.bodyPitchCurrent - prevPitch) > 0.0001) moved = true;
      rig.bodyRoot.rotation.x = D.bodyPitchCurrent;
    }

    return { moved, shadowDirty };
  }

  private updateTour(dt: number): boolean {
    const T = this.tour;
    if (!T.active || T.paused || !T.posCurve || !T.tgtCurve || !this.camera || !this.controls) {
      return false;
    }

    T.elapsed += dt;
    const rawU = Math.min(1, T.elapsed / T.duration);
    const u =
      rawU < 0.06
        ? (rawU / 0.06) * (rawU / 0.06) * 0.06
        : rawU > 0.94
          ? 1 - ((1 - rawU) / 0.06) * ((1 - rawU) / 0.06) * 0.06
          : rawU;

    T.posCurve.getPointAt(THREE.MathUtils.clamp(u, 0, 1), this.tourPosTmp);
    T.tgtCurve.getPointAt(THREE.MathUtils.clamp(u, 0, 1), this.tourTgtTmp);

    const alpha = 1 - Math.exp(-9 * dt);
    this.camera.position.lerp(this.tourPosTmp, alpha);
    this.controls.target.lerp(this.tourTgtTmp, alpha);

    const targetFov = sampleFovKeys(T.fovKeys, rawU);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5.0, dt);
      this.camera.updateProjectionMatrix();
    }

    for (let i = 0; i < T.events.length; i++) {
      if (!T.firedEvents.has(i) && rawU >= T.events[i].at) {
        T.firedEvents.add(i);
        T.events[i].run();
      }
    }

    // Throttle HUD progress callback to ~15Hz (smooth CSS transition, near-zero DOM overhead)
    if (T.elapsed - T.lastProgressEmitSec >= 0.065 || rawU >= 1) {
      T.lastProgressEmitSec = T.elapsed;
      this.callbacks.onTourProgress?.(
        Math.min(100, rawU * 100),
        `${formatSec(T.elapsed)} / ${formatSec(T.duration)}`,
      );
    }

    if (rawU >= 1) {
      this.stopTour(true);
      this.callbacks.onToast?.('Đã hoàn tất tham quan tự động');
    }
    return true;
  }

  private animate = () => {
    if (this.disposed || !this.renderer || !this.scene || !this.camera || !this.controls || !this.timer) {
      return;
    }

    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.05);
    const elapsed = this.timer.getElapsed();

    let active = false;
    let shadowDirty = false;

    if (this.tour.active && !this.tour.paused) {
      if (this.updateTour(dt)) active = true;
    } else if (this.camAnim) {
      this.camAnim.t += dt / this.camAnim.dur;
      const raw = Math.min(1, this.camAnim.t);
      const ease = 1 - Math.pow(1 - raw, 3);
      this.camera.position.lerpVectors(this.camAnim.startPos, this.camAnim.endPos, ease);
      this.controls.target.lerpVectors(this.camAnim.startTgt, this.camAnim.endTgt, ease);
      if (raw >= 1) this.camAnim = null;
      active = true;
    }

    const driveRes = this.updateDriveAndArticulation(dt, elapsed);
    if (driveRes.moved) active = true;
    if (driveRes.shadowDirty) shadowDirty = true;

    if (this.updateAutomotiveLighting(dt, elapsed)) active = true;

    if (Math.abs(this.explodeTarget - this.explodeCurrent) > 0.0008) {
      const speed = this.explodePlaying ? 2.4 : 8.0;
      this.explodeCurrent = THREE.MathUtils.damp(this.explodeCurrent, this.explodeTarget, speed, dt);
      if (Math.abs(this.explodeTarget - this.explodeCurrent) < 0.001) {
        this.explodeCurrent = this.explodeTarget;
        this.explodePlaying = false;
      }
      this.applyExplodeAmount(this.explodeCurrent);
      active = true;
      shadowDirty = true;
    }

    this.controls.update(dt);
    const camMoved =
      this.camera.position.distanceToSquared(this.lastCamPos) > 1e-8 ||
      this.controls.target.distanceToSquared(this.lastCamTarget) > 1e-8;
    if (camMoved) {
      this.lastCamPos.copy(this.camera.position);
      this.lastCamTarget.copy(this.controls.target);
      active = true;
    }

    if (this.controls.autoRotate || this.isDraggingOrbit) {
      active = true;
    }

    if (!active && this.dirtyFrames <= 0) {
      return;
    }
    if (this.dirtyFrames > 0) this.dirtyFrames--;
    if (shadowDirty && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.loadToken++;

    window.clearTimeout(this.drsRestoreTimer);
    this.clearStaggerTimers();
    this.soundSynth.dispose();

    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('pointerdown', this.onCanvasPointerDown);

    this.controls?.removeEventListener('start', this.onControlsStart);
    this.controls?.removeEventListener('end', this.onControlsEnd);
    this.controls?.removeEventListener('change', this.onControlsChange);
    this.controls?.dispose();
    this.controls = null;

    this.timer?.disconnect();
    this.timer = null;

    this.renderer?.setAnimationLoop(null);
    this.disposeCurrentModel();

    for (const item of this.stageDisposables) {
      item.dispose();
    }
    this.stageDisposables = [];

    this.studioEnvTex?.dispose();
    this.studioEnvTex = null;

    this.bloomPass?.dispose();
    this.bloomPass = null;

    this.dracoLoader?.dispose();
    this.dracoLoader = null;
    this.gltfLoader = null;

    this.renderer?.dispose();
    this.renderer = null;
    this.scene = null;
    this.camera = null;
  }
}
