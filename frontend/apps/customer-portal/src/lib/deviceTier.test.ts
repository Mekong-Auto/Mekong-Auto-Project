// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

function mockEnvironment(opts: {
  width: number;
  deviceMemory?: number;
  hardwareConcurrency?: number;
  effectiveType?: string;
  saveData?: boolean;
  gpuRenderer?: string | null;
}) {
  Object.defineProperty(window, 'innerWidth', {
    value: opts.width,
    configurable: true,
  });
  Object.defineProperty(navigator, 'deviceMemory', {
    value: opts.deviceMemory,
    configurable: true,
  });
  Object.defineProperty(navigator, 'hardwareConcurrency', {
    value: opts.hardwareConcurrency ?? 8,
    configurable: true,
  });
  Object.defineProperty(navigator, 'connection', {
    value: {
      effectiveType: opts.effectiveType ?? '4g',
      saveData: opts.saveData ?? false,
    },
    configurable: true,
  });

  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((type: string) => {
    if (type !== 'webgl2' && type !== 'webgl') return null;
    if (opts.gpuRenderer === null) return null;
    return {
      getExtension: (name: string) => {
        if (name === 'WEBGL_debug_renderer_info') {
          return { UNMASKED_RENDERER_WEBGL: 0x9246 };
        }
        if (name === 'WEBGL_lose_context') {
          return { loseContext: vi.fn() };
        }
        return null;
      },
      getParameter: () => opts.gpuRenderer ?? '',
    } as unknown as WebGLRenderingContext;
  }) as typeof HTMLCanvasElement.prototype.getContext);
}

describe('deviceTier GPU & network classification', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('classifies mobile viewport as low and disables auto 3D + shadows', async () => {
    mockEnvironment({
      width: 390,
      deviceMemory: 8,
      gpuRenderer: 'Apple GPU',
    });
    const { getDevice3DProfile } = await import('./deviceTier');
    const profile = getDevice3DProfile();
    expect(profile.tier).toBe('low');
    expect(profile.autoStartHero3D).toBe(false);
    expect(profile.enableShadows).toBe(false);
  });

  it('classifies 8GB / 8-core laptop with Intel Iris Xe as mid with opt-in 3D and no shadows', async () => {
    mockEnvironment({
      width: 1440,
      deviceMemory: 8,
      hardwareConcurrency: 8,
      gpuRenderer: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0)',
    });
    const { getDevice3DProfile } = await import('./deviceTier');
    const profile = getDevice3DProfile();
    expect(profile.tier).toBe('mid');
    expect(profile.autoStartHero3D).toBe(false);
    expect(profile.enableShadows).toBe(false);
    expect(profile.maxPixelRatio).toBe(1);
  });

  it('falls back to mid (opt-in 3D) when GPU renderer string is masked/unknown', async () => {
    mockEnvironment({
      width: 1440,
      deviceMemory: 8,
      hardwareConcurrency: 8,
      gpuRenderer: '',
    });
    const { getDevice3DProfile } = await import('./deviceTier');
    const profile = getDevice3DProfile();
    expect(profile.tier).toBe('mid');
    expect(profile.autoStartHero3D).toBe(false);
  });

  it('classifies desktop with confirmed discrete NVIDIA RTX GPU as high with capped pixelRatio and shadowMapSize', async () => {
    mockEnvironment({
      width: 1440,
      deviceMemory: 8,
      hardwareConcurrency: 12,
      gpuRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0)',
    });
    const { getDevice3DProfile } = await import('./deviceTier');
    const profile = getDevice3DProfile();
    expect(profile.tier).toBe('high');
    expect(profile.autoStartHero3D).toBe(true);
    expect(profile.autoWarmConfigurator3D).toBe(false);
    expect(profile.enableShadows).toBe(true);
    expect(profile.shadowMapSize).toBe(768);
    expect(profile.maxPixelRatio).toBe(1.35);
  });

  it('downgrades even strong desktop GPU to low on 3g slow network', async () => {
    mockEnvironment({
      width: 1440,
      deviceMemory: 8,
      hardwareConcurrency: 12,
      effectiveType: '3g',
      gpuRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)',
    });
    const { getDevice3DProfile } = await import('./deviceTier');
    const profile = getDevice3DProfile();
    expect(profile.tier).toBe('low');
    expect(profile.autoStartHero3D).toBe(false);
  });
});
