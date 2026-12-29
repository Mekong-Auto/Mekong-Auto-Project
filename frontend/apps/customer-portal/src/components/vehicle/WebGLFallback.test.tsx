// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const { webglState } = vi.hoisted(() => ({
  webglState: { shouldThrow: true },
}));

vi.mock('three', async () => {
  const actual = await vi.importActual<typeof import('three')>('three');
  class MockWebGLRenderer {
    domElement: HTMLCanvasElement;
    shadowMap = { enabled: false, type: 0, autoUpdate: true, needsUpdate: false };
    toneMapping = 0;
    toneMappingExposure = 1;
    outputColorSpace = '';
    private lost = false;

    constructor(opts?: { canvas?: HTMLCanvasElement }) {
      if (webglState.shouldThrow) {
        throw new Error('Error creating WebGL context.');
      }
      this.domElement = opts?.canvas ?? document.createElement('canvas');
    }
    setPixelRatio() {}
    setSize() {}
    setClearColor() {}
    setAnimationLoop() {}
    render() {}
    compileAsync() {
      return Promise.resolve();
    }
    dispose() {
      this.lost = true;
    }
    getContext() {
      return { isContextLost: () => this.lost };
    }
  }
  class MockPMREMGenerator {
    fromScene() {
      return { texture: {}, dispose: () => {} };
    }
    dispose() {}
  }
  return {
    ...actual,
    WebGLRenderer: MockWebGLRenderer,
    PMREMGenerator: MockPMREMGenerator,
  };
});

vi.mock('three/addons/controls/OrbitControls.js', () => ({
  OrbitControls: class {
    target = { copy: () => {}, lerp: () => {}, clone: () => ({}) };
    enableDamping = false;
    dampingFactor = 0;
    enablePan = false;
    minDistance = 1;
    maxDistance = 10;
    minPolarAngle = 0;
    maxPolarAngle = 1;
    autoRotate = false;
    autoRotateSpeed = 1;
    zoomSpeed = 1;
    addEventListener() {}
    removeEventListener() {}
    update() {}
    dispose() {}
  },
}));

vi.mock('three/addons/environments/RoomEnvironment.js', () => ({
  RoomEnvironment: class {
    dispose() {}
  },
}));

vi.mock('three/addons/loaders/DRACOLoader.js', () => ({
  DRACOLoader: class {
    setDecoderPath() {}
    preload() {}
  },
}));

vi.mock('three/addons/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    setDRACOLoader() {
      return this;
    }
    load() {}
    parse() {}
  },
}));

import {
  acquireCamryHeroController,
  getHeroPreloadState,
  warmCamryHeroController,
} from '../home/camryHeroRig';
import { Vehicle3DStage } from './Vehicle3DStage';

describe('WebGL unavailable & context-lost resilience', () => {
  beforeEach(() => {
    webglState.shouldThrow = true;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    );
  });

  afterEach(() => {
    cleanup();
    document.getElementById('mekong-configurator-webgl-park')?.remove();
    document.getElementById('mekong-hero-webgl-park')?.remove();
    vi.unstubAllGlobals();
  });

  it('marks hero preload failed immediately without throwing when WebGLRenderer fails', () => {
    expect(() => warmCamryHeroController()).not.toThrow();
    const state = getHeroPreloadState();
    expect(state.failed).toBe(true);
    expect(state.progress).toBe(100);

    const host = document.createElement('div');
    expect(acquireCamryHeroController(host, false, 0)).toBeNull();
  });

  it('renders Vehicle3DStage fallback UI instead of crashing when WebGL is unavailable', () => {
    const onSwitchToPhoto = vi.fn();
    render(
      <Vehicle3DStage
        modelCode="vios"
        paintHex="#a5121b"
        paintFinish="gloss"
        autoRotate={false}
        active
        onSwitchToPhoto={onSwitchToPhoto}
      />,
    );

    expect(screen.getByText('Không thể tải mô hình 3D lúc này')).toBeDefined();
    const backBtn = screen.getByRole('button', { name: 'Quay lại chế độ Hình ảnh' });
    fireEvent.click(backBtn);
    expect(onSwitchToPhoto).toHaveBeenCalledTimes(1);
  });

  it('handles webglcontextlost cleanly, prevents default, removes parkHost, and shows fallback UI', () => {
    webglState.shouldThrow = false;
    const { container } = render(
      <Vehicle3DStage
        modelCode="vios"
        paintHex="#a5121b"
        paintFinish="gloss"
        autoRotate={false}
        active
      />,
    );

    expect(document.querySelectorAll('#mekong-configurator-webgl-park').length).toBe(1);
    const canvas = container.querySelector('canvas');
    expect(canvas).not.toBeNull();

    const lostEvent = new Event('webglcontextlost', { cancelable: true });
    act(() => {
      canvas!.dispatchEvent(lostEvent);
    });

    expect(lostEvent.defaultPrevented).toBe(true);
    expect(document.querySelectorAll('#mekong-configurator-webgl-park').length).toBe(0);
    expect(screen.getByText('Không thể tải mô hình 3D lúc này')).toBeDefined();
  });
});
