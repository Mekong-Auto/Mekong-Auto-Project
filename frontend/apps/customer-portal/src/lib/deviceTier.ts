export type DeviceTier = 'low' | 'mid' | 'high';

export interface Device3DProfile {
  tier: DeviceTier;
  isMobileViewport: boolean;
  /** Tự động chạy 3D Hero ngay trên Trang chủ (máy yếu/mobile hiện ảnh HD trước + nút mở 3D). */
  autoStartHero3D: boolean;
  /** Tự động tải ngầm 3D Configurator sau khi vào trang chi tiết (chỉ bật trên Desktop cấu hình cao). */
  autoWarmConfigurator3D: boolean;
  maxPixelRatio: number;
  antialias: boolean;
  enableShadows: boolean;
  shadowMapSize: number;
  gltfCacheMaxEntries: number;
}

interface NavigatorWithDeviceHints extends Navigator {
  deviceMemory?: number;
  connection?: {
    saveData?: boolean;
    effectiveType?: string;
  };
}

let cachedRendererHint: string | null | undefined;

function probeWebGLRendererString(): string | null {
  if (cachedRendererHint !== undefined) return cachedRendererHint;
  cachedRendererHint = null;
  if (typeof document === 'undefined') return null;

  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2', { powerPreference: 'high-performance' }) as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl', { powerPreference: 'high-performance' }) as WebGLRenderingContext | null);
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const raw = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      if (typeof raw === 'string') {
        cachedRendererHint = raw;
      }
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    cachedRendererHint = null;
  }
  return cachedRendererHint;
}

let cachedTier: DeviceTier | null = null;

/**
 * Phân tầng hiệu năng thiết bị (`low` / `mid` / `high`) để thích ứng cấu hình 3D:
 * - `low`: mobile màn hình nhỏ (<768px), RAM <= 4 GB, CPU <= 4 luồng, Data Saver, hoặc GPU giả lập phần mềm.
 * - `mid`: laptop GPU tích hợp (Intel UHD/HD/Iris, Mesa...) hoặc RAM/CPU tầm trung.
 * - `high`: PC / laptop GPU rời / Apple Silicon.
 */
export function detectDeviceTier(): DeviceTier {
  if (cachedTier) return cachedTier;
  if (typeof window === 'undefined') return 'high';

  const nav = navigator as NavigatorWithDeviceHints;
  const isMobileViewport = window.innerWidth < 768;
  const saveData = Boolean(nav.connection?.saveData);
  const slowNet =
    nav.connection?.effectiveType === '2g' || nav.connection?.effectiveType === 'slow-2g';
  const lowMem = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4;
  const lowCpu = typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4;

  if (isMobileViewport || saveData || slowNet || lowMem || lowCpu) {
    cachedTier = 'low';
    return cachedTier;
  }

  const gpu = probeWebGLRendererString() ?? '';
  if (/swiftshader|llvmpipe|software|microsoft basic render|subzero/i.test(gpu)) {
    cachedTier = 'low';
    return cachedTier;
  }

  const midMem = typeof nav.deviceMemory === 'number' && nav.deviceMemory < 8;
  const midCpu = typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency < 8;
  const integratedGpu = /intel.*(uhd|hd graphics|iris)|mesa|radeon\(tm\) graphics/i.test(gpu);

  if (midMem || midCpu || integratedGpu) {
    cachedTier = 'mid';
    return cachedTier;
  }

  cachedTier = 'high';
  return cachedTier;
}

export function getDevice3DProfile(): Device3DProfile {
  const tier = detectDeviceTier();
  const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;

  if (tier === 'low') {
    return {
      tier,
      isMobileViewport,
      autoStartHero3D: false,
      autoWarmConfigurator3D: false,
      maxPixelRatio: 1,
      antialias: false,
      enableShadows: false,
      shadowMapSize: 0,
      gltfCacheMaxEntries: 1,
    };
  }

  if (tier === 'mid') {
    return {
      tier,
      isMobileViewport,
      autoStartHero3D: true,
      autoWarmConfigurator3D: false,
      maxPixelRatio: 1.25,
      antialias: true,
      enableShadows: true,
      shadowMapSize: 512,
      gltfCacheMaxEntries: 2,
    };
  }

  return {
    tier,
    isMobileViewport,
    autoStartHero3D: true,
    autoWarmConfigurator3D: true,
    maxPixelRatio: 1.5,
    antialias: true,
    enableShadows: true,
    shadowMapSize: 1024,
    gltfCacheMaxEntries: 2,
  };
}
