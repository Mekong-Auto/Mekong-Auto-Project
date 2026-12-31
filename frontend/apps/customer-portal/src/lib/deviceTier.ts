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
 * - `low`: mobile màn hình nhỏ (<768px), RAM <= 4 GB, CPU <= 4 luồng, Data Saver, mạng 2G/3G, hoặc GPU giả lập phần mềm.
 * - `mid`: laptop GPU tích hợp (Intel UHD/HD/Iris, AMD tích hợp, Mesa), tablet, hoặc trình duyệt ẩn GPU string -> mở Trang chủ 2D tức thì (<1s) + nút "Mở chế độ 3D" 1 chạm, tắt ShadowMap để giữ 60fps.
 * - `high`: PC / laptop có GPU rời rõ ràng (NVIDIA GeForce/RTX/GTX/Quadro, AMD Radeon RX/Pro, Intel Arc) hoặc Apple Silicon trên desktop (>=1024px) + mạng ổn định.
 */
export function detectDeviceTier(): DeviceTier {
  if (cachedTier) return cachedTier;
  if (typeof window === 'undefined') return 'high';

  const nav = navigator as NavigatorWithDeviceHints;
  const isMobileViewport = window.innerWidth < 768;
  const isDesktopViewport = window.innerWidth >= 1024;
  const saveData = Boolean(nav.connection?.saveData);
  const slowNet =
    nav.connection?.effectiveType === '2g' ||
    nav.connection?.effectiveType === 'slow-2g' ||
    nav.connection?.effectiveType === '3g';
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
  const midCpu = typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency < 6;
  const integratedGpu =
    /intel.*(uhd|hd graphics|iris)|mesa|radeon\(tm\) graphics|vega\s*\d*|radeon\s*(610m|660m|680m|740m|760m|780m|880m|890m)/i.test(
      gpu,
    );

  if (midMem || midCpu || integratedGpu || !isDesktopViewport) {
    cachedTier = 'mid';
    return cachedTier;
  }

  // Chỉ tự kích hoạt Hero 3D trên máy xác nhận có GPU hiệu năng cao (GPU rời / Apple Silicon).
  // Mọi trường hợp GPU ẩn hoặc không rõ danh tính đều rơi về `mid` để tránh làm đơ máy người dùng phổ thông.
  const confirmedStrongGpu =
    /nvidia|geforce|\brtx\b|\bgtx\b|quadro|titan|radeon\s*(rx|pro|r9|vii|fury)|intel.*arc|apple\s*(m[1-9]|gpu)/i.test(
      gpu,
    );

  cachedTier = confirmedStrongGpu ? 'high' : 'mid';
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
      autoStartHero3D: false,
      autoWarmConfigurator3D: false,
      maxPixelRatio: 1,
      antialias: true,
      enableShadows: false,
      shadowMapSize: 0,
      gltfCacheMaxEntries: 1,
    };
  }

  return {
    tier,
    isMobileViewport,
    autoStartHero3D: true,
    autoWarmConfigurator3D: false,
    maxPixelRatio: 1.35,
    antialias: true,
    enableShadows: true,
    shadowMapSize: 768,
    gltfCacheMaxEntries: 2,
  };
}
