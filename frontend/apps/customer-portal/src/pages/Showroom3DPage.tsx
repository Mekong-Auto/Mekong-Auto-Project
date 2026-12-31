import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Box,
  Camera,
  CarFront,
  Check,
  ChevronLeft,
  ChevronRight,
  Gauge,
  Maximize2,
  Minimize2,
  PanelRight,
  Play,
  RotateCcw,
  Sun,
} from 'lucide-react';
import { cn } from '../lib/cn';
import { Logo } from '../components/site/Logo';
import {
  findShowroomCarIndex,
  getShowroomPaintsForModel,
  isLightPaintHex,
  SHOWROOM_DETAIL_CAMERAS,
  SHOWROOM_ENVS,
  SHOWROOM_EXTERIOR_CAMERAS,
  SHOWROOM_FINISHES,
  SHOWROOM_FLEET,
  SHOWROOM_TOURS,
  type ShowroomEnvId,
  type ShowroomPanelKey,
} from '../components/showroom/showroomCatalog';
import {
  Showroom3DEngine,
  type ShowroomUiSnapshot,
} from '../components/showroom/showroomEngine';
import './Showroom3DPage.css';

type SidebarTabId = 'vehicle' | 'experience' | 'space';

const ENV_LIST: ShowroomEnvId[] = ['bright', 'dark', 'sunset', 'night'];
const SPEED_OPTIONS = [
  { value: 0, label: 'Dừng' },
  { value: 30, label: '30' },
  { value: 60, label: '60' },
  { value: 90, label: '90 km/h' },
];

function createInitialSnapshot(initialIndex: number): ShowroomUiSnapshot {
  const car = SHOWROOM_FLEET[initialIndex] ?? SHOWROOM_FLEET[0];
  const carPaints = getShowroomPaintsForModel(car.modelCode);
  const defPaint = carPaints.find((p) => p.code === car.defaultColor) ?? carPaints[0];
  return {
    carIndex: initialIndex,
    activeCar: car,
    activeEnv: 'bright',
    stageTheme: 'light',
    loading: true,
    loadingModelName: car.name,
    webglError: null,
    paintCode: defPaint.code,
    paintLabel: `${defPaint.code} · ${defPaint.name}`,
    availablePaints: carPaints,
    paintFinish: 'gloss',
    hasTwoToneRoof: car.roofMats.length > 0,
    twoToneRoof: Boolean(defPaint.twoToneRoof),
    activeCamPreset: 'hero',
    autoRotate: false,
    soundEnabled: false,
    isPickup: car.id === 'hilux_2026',
    hasSunroof: car.id === 'camry_2025',
    panels: {
      hood: { available: false, open: false },
      trunk: { available: false, open: false },
      doorFL: { available: false, open: false },
      doorFR: { available: false, open: false },
      doorRL: { available: false, open: false },
      doorRR: { available: false, open: false },
      sunroof: { available: false, open: false },
    },
    lights: {
      drl: true,
      headMode: 0,
      brake: false,
      cabin: true,
      turnMode: 'off',
    },
    speedKmh: 0,
    steerDeg: 0,
    explodePct: 0,
    tour: {
      active: false,
      paused: false,
      id: null,
      title: '',
      durationSec: 18,
    },
  };
}

function sliderStyle(value: number, min: number, max: number): CSSProperties {
  const pct = ((value - min) / Math.max(1, max - min)) * 100;
  return { '--slider-progress': `${pct.toFixed(2)}%` } as CSSProperties;
}

export function Showroom3DPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialIndexRef = useRef(findShowroomCarIndex(searchParams.get('model')));

  const stageRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Showroom3DEngine | null>(null);
  const tourFillRef = useRef<HTMLDivElement>(null);
  const tourTimeRef = useRef<HTMLSpanElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [ui, setUi] = useState<ShowroomUiSnapshot>(() =>
    createInitialSnapshot(initialIndexRef.current),
  );
  const [activeTab, setActiveTab] = useState<SidebarTabId>('vehicle');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [hintFaded, setHintFaded] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = `${ui.activeCar.name} — Phòng trưng bày 3D · Mekong Auto`;
    return () => {
      document.title = prevTitle;
    };
  }, [ui.activeCar.name]);

  useEffect(() => {
    const stageEl = stageRef.current;
    const canvasEl = canvasRef.current;
    if (!stageEl || !canvasEl) return;

    const showToast = (msg: string) => {
      setToastMsg(msg);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => {
        setToastMsg(null);
        toastTimerRef.current = null;
      }, 2600);
    };

    const engine = new Showroom3DEngine(stageEl, canvasEl, initialIndexRef.current, {
      onUiChange: (next) => setUi(next),
      onTourProgress: (pct, timeLabel) => {
        if (tourFillRef.current) tourFillRef.current.style.width = `${pct.toFixed(1)}%`;
        if (tourTimeRef.current) tourTimeRef.current.textContent = timeLabel;
      },
      onToast: showToast,
      onFirstInteract: () => setHintFaded(true),
    });
    engineRef.current = engine;

    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Re-measure canvas cleanly after sidebar collapse / zen transition finishes
  useEffect(() => {
    const timer = window.setTimeout(() => engineRef.current?.handleResize(), 350);
    return () => window.clearTimeout(timer);
  }, [sidebarCollapsed, zenMode]);

  // Keyboard shortcuts: Esc exits tour/fullscreen, R resets camera view
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (event.key === 'Escape') {
        engineRef.current?.stopTour();
        setZenMode(false);
      } else if (event.key.toLowerCase() === 'r') {
        engineRef.current?.jumpToCameraPreset('hero');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectCar = (idx: number) => {
    const car = SHOWROOM_FLEET[idx];
    if (!car) return;
    setSearchParams({ model: car.modelCode }, { replace: true });
    void engineRef.current?.selectCar(idx);
  };

  const renderPanelBtn = (key: ShowroomPanelKey, label: string, fullWidth = false) => {
    const state = ui.panels[key];
    return (
      <button
        key={key}
        type="button"
        disabled={!state.available}
        onClick={() => engineRef.current?.togglePanel(key)}
        className={cn(
          'sr-part-toggle',
          fullWidth && 'is-full',
          state.open && 'is-open',
        )}
      >
        <span>{label}</span>
        <span className="sr-part-state">
          {!state.available ? '—' : state.open ? 'Đang mở' : 'Đóng'}
        </span>
      </button>
    );
  };

  const hasDoors =
    ui.panels.doorFL.available ||
    ui.panels.doorFR.available ||
    ui.panels.doorRL.available ||
    ui.panels.doorRR.available;
  const availablePanelCount = (
    ['hood', 'doorFL', 'doorFR', 'doorRL', 'doorRR', 'sunroof', 'trunk'] as ShowroomPanelKey[]
  ).filter((k) => ui.panels[k].available).length;

  const headLightLabel =
    ui.lights.headMode === 0
      ? 'Đèn pha: Tắt'
      : ui.lights.headMode === 1
        ? 'Đèn Cos'
        : 'Đèn Pha (Cao)';

  return (
    <div
      className={cn(
        'mk-showroom-root',
        sidebarCollapsed && 'is-sidebar-collapsed',
        zenMode && 'is-zen-mode',
      )}
    >
      {/* ================================================================ */}
      {/* FULL-BLEED 3D INTERACTIVE STAGE                                  */}
      {/* ================================================================ */}
      <main
        ref={stageRef}
        className={cn('sr-stage', ui.tour.active && 'has-letterbox')}
        data-stage-theme={ui.stageTheme}
      >
        <canvas
          ref={canvasRef}
          className="sr-canvas"
          aria-label="Không gian trưng bày mô hình xe 3D tương tác Mekong Auto"
        />

        {/* Subtle Cinematic Letterbox Bars (during 360° Guided Tour) */}
        <div className="sr-letterbox is-top" aria-hidden="true" />
        <div className="sr-letterbox is-bottom" aria-hidden="true" />

        {/* Minimalist Loading Pill */}
        {ui.loading && !ui.webglError ? (
          <div className="sr-loader-overlay" role="status" aria-live="polite">
            <div className="sr-loader-pill">
              <span className="sr-spinner" aria-hidden="true" />
              <span>{ui.loadingModelName}</span>
            </div>
          </div>
        ) : null}

        {/* WebGL Unavailable / Context Lost Fallback */}
        {ui.webglError ? (
          <div className="sr-webgl-fallback" role="alert">
            <div className="sr-fallback-card">
              <div className="sr-fallback-icon" aria-hidden="true">
                <Box size={24} />
              </div>
              <h2>Không thể khởi tạo khung hình 3D</h2>
              <p>{ui.webglError}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  className="sr-pill-btn is-primary"
                  onClick={() => window.location.reload()}
                >
                  Tải lại trang
                </button>
                <Link to="/customer/vehicles" className="sr-pill-btn is-secondary">
                  Xem danh mục xe
                </Link>
              </div>
            </div>
          </div>
        ) : null}

        {/* Top Floating Stage Bar */}
        <header className="sr-hud-top">
          <div className="sr-hud-cluster">
            <Link
              to="/customer/vehicles"
              className="sr-action-pill"
              title="Quay về trang dòng xe Mekong Auto"
              aria-label="Quay về trang dòng xe Mekong Auto"
            >
              <ArrowLeft size={15} />
              <span className="hidden sm:inline">Dòng xe</span>
            </Link>

            <button
              type="button"
              className="sr-icon-pill"
              onClick={() => setSidebarCollapsed((v) => !v)}
              title="Thu gọn hoặc mở bảng tùy chỉnh"
              aria-label="Thu gọn hoặc mở bảng tùy chỉnh"
              aria-expanded={!sidebarCollapsed}
            >
              <PanelRight size={17} />
            </button>

            <div className="sr-model-pill">
              <div className="sr-model-pill-head">
                <h1 className="sr-car-title">{ui.activeCar.name}</h1>
                <span className="sr-car-badge">{ui.activeCar.badge}</span>
              </div>
              <p className="sr-car-meta">
                {ui.activeCar.segment} · {ui.activeCar.powertrain} · Từ {ui.activeCar.priceLabel}
              </p>
            </div>
          </div>

          <div className="sr-hud-cluster">
            <button
              type="button"
              className="sr-icon-pill"
              onClick={() => engineRef.current?.jumpToCameraPreset('hero')}
              title="Đặt lại góc nhìn mặc định (R)"
              aria-label="Đặt lại góc nhìn mặc định"
            >
              <RotateCcw size={16} />
            </button>

            <button
              type="button"
              className="sr-action-pill"
              onClick={() => engineRef.current?.captureScreenshot()}
              title="Lưu ảnh góc nhìn hiện tại (PNG)"
            >
              <Camera size={15} />
              <span className="hidden sm:inline">Lưu ảnh</span>
            </button>

            <button
              type="button"
              className="sr-icon-pill"
              onClick={() => setZenMode(true)}
              title="Xem toàn màn hình"
              aria-label="Xem toàn màn hình"
            >
              <Maximize2 size={16} />
            </button>
          </div>
        </header>

        {/* Restore Button in Zen Fullscreen Mode */}
        <button
          type="button"
          className="sr-zen-exit"
          onClick={() => setZenMode(false)}
        >
          <Minimize2 size={15} />
          <span>Hiện bảng tùy chỉnh</span>
        </button>

        {/* Floating Guided Tour Playback Pill */}
        {ui.tour.active ? (
          <div className="sr-tour-hud" role="region" aria-label="Điều khiển tham quan tự động">
            <div className="sr-tour-meta">
              <span className="sr-tour-badge">TOUR 360°</span>
              <span className="sr-tour-title">{ui.tour.title}</span>
              <span ref={tourTimeRef} className="sr-tour-time sr-num">
                00:00 / 00:{String(ui.tour.durationSec).padStart(2, '0')}
              </span>
            </div>
            <div className="sr-tour-track">
              <div ref={tourFillRef} className="sr-tour-fill" />
            </div>
            <div className="sr-tour-actions">
              <button
                type="button"
                className="sr-mini-btn"
                onClick={() => engineRef.current?.togglePauseTour()}
              >
                {ui.tour.paused ? 'Tiếp tục' : 'Tạm dừng'}
              </button>
              <button
                type="button"
                className="sr-mini-btn is-danger"
                onClick={() => engineRef.current?.stopTour()}
              >
                Dừng lại
              </button>
            </div>
          </div>
        ) : null}

        {/* Subtle Gesture Hint */}
        <div className={cn('sr-stage-hint', hintFaded && 'is-faded')} aria-hidden="true">
          Kéo để xoay 360° · Cuộn để thu phóng
        </div>

        {/* Floating Quick Camera Dock */}
        <nav className="sr-camera-dock" aria-label="Chọn nhanh góc nhìn xe">
          {SHOWROOM_EXTERIOR_CAMERAS.map((cam) => (
            <button
              key={cam.id}
              type="button"
              onClick={() => engineRef.current?.jumpToCameraPreset(cam.id)}
              className={cn(
                'sr-cam-chip',
                ui.activeCamPreset === cam.id && !ui.tour.active && 'is-active',
              )}
            >
              {cam.label}
            </button>
          ))}
          <span className="sr-dock-sep" aria-hidden="true" />
          {SHOWROOM_DETAIL_CAMERAS.map((cam) => (
            <button
              key={cam.id}
              type="button"
              onClick={() => engineRef.current?.jumpToCameraPreset(cam.id)}
              className={cn(
                'sr-cam-chip',
                ui.activeCamPreset === cam.id && !ui.tour.active && 'is-active',
              )}
            >
              {cam.label}
            </button>
          ))}
          <span className="sr-dock-sep" aria-hidden="true" />
          <button
            type="button"
            onClick={() => {
              if (ui.tour.active) engineRef.current?.stopTour();
              else engineRef.current?.startTour('reveal');
            }}
            className={cn('sr-cam-chip is-tour-trigger', ui.tour.active && 'is-active')}
          >
            <Play size={11} fill="currentColor" aria-hidden="true" />
            <span>Tour 360°</span>
          </button>
        </nav>

        {/* Toast Notification */}
        <div className={cn('sr-toast', toastMsg && 'is-visible')} role="status" aria-live="polite">
          {toastMsg ?? ''}
        </div>
      </main>

      {/* ================================================================ */}
      {/* RIGHT DOCKED MEKONG AUTO CONTROL SIDEBAR                         */}
      {/* ================================================================ */}
      <aside className="sr-sidebar" aria-label="Bảng tùy chỉnh Phòng trưng bày 3D">
        <div className="sr-sidebar-brand">
          <Link to="/customer" className="sr-brand-link" aria-label="Về trang chủ Mekong Auto">
            <Logo className="h-7" />
          </Link>
          <span className="sr-fleet-pill sr-num">8 dòng xe</span>
        </div>

        <div className="sr-sidebar-tabs" role="tablist" aria-label="Danh mục tùy chỉnh">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'vehicle'}
            onClick={() => setActiveTab('vehicle')}
            className={cn('sr-tab-btn', activeTab === 'vehicle' && 'is-active')}
          >
            <CarFront size={14} />
            <span>Xe &amp; Màu</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'experience'}
            onClick={() => setActiveTab('experience')}
            className={cn('sr-tab-btn', activeTab === 'experience' && 'is-active')}
          >
            <Gauge size={14} />
            <span>Trải nghiệm</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'space'}
            onClick={() => setActiveTab('space')}
            className={cn('sr-tab-btn', activeTab === 'space' && 'is-active')}
          >
            <Sun size={14} />
            <span>Không gian</span>
          </button>
        </div>

        <div className="sr-sidebar-scroll">
          {/* TAB 1: VEHICLE SELECTION & FACTORY PAINT */}
          {activeTab === 'vehicle' ? (
            <section role="tabpanel">
              <div className="sr-panel-group">
                <div className="sr-group-head">
                  <h2>Chọn dòng xe Toyota</h2>
                </div>
                <div
                  className="sr-fleet-list"
                  role="listbox"
                  aria-label="Danh sách 8 dòng xe Toyota"
                >
                  {SHOWROOM_FLEET.map((car, idx) => {
                    const active = idx === ui.carIndex;
                    return (
                      <button
                        key={car.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => handleSelectCar(idx)}
                        className={cn('sr-fleet-item', active && 'is-active')}
                      >
                        <span className="sr-fleet-name">{car.shortName}</span>
                        <span className="sr-fleet-foot">
                          <span className="sr-fleet-sub">{car.shortSegment}</span>
                          <span className="sr-fleet-price sr-num">{car.priceLabel}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sr-panel-group">
                <div className="sr-group-head">
                  <h2>Màu sơn ngoại thất</h2>
                  <button
                    type="button"
                    className="sr-text-link"
                    onClick={() => engineRef.current?.resetOriginalPaint()}
                  >
                    Màu gốc
                  </button>
                </div>
                <p className="sr-active-paint-label">{ui.paintLabel}</p>
                <div
                  className="sr-swatch-grid"
                  role="radiogroup"
                  aria-label={`Chọn màu sơn chính hãng ${ui.activeCar.name}`}
                >
                  {ui.availablePaints.map((p) => {
                    const active = p.code === ui.paintCode;
                    const light = isLightPaintHex(p.hex);
                    const swatchBg = p.twoToneRoof
                      ? `linear-gradient(135deg, #13161c 0% 42%, ${p.hex} 42% 100%)`
                      : p.hex;
                    return (
                      <button
                        key={p.code}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-label={`${p.name} (${p.code})`}
                        title={`${p.code} · ${p.name}`}
                        style={{ '--swatch-bg': swatchBg } as CSSProperties}
                        onClick={() => engineRef.current?.applyPaintOption(p)}
                        className={cn('sr-swatch-btn', active && 'is-active')}
                      >
                        {active ? (
                          <Check
                            size={15}
                            strokeWidth={2.8}
                            color={light && !p.twoToneRoof ? '#0a0c10' : '#ffffff'}
                            aria-hidden="true"
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                {ui.hasTwoToneRoof ? (
                  <label className="sr-switch-row is-compact">
                    <span>Nóc sơn đen 2 tông thể thao</span>
                    <input
                      type="checkbox"
                      checked={ui.twoToneRoof}
                      onChange={(e) => engineRef.current?.setTwoToneRoof(e.target.checked)}
                    />
                  </label>
                ) : null}
              </div>

              <div className="sr-panel-group">
                <div className="sr-group-head">
                  <h2>Bề mặt sơn</h2>
                </div>
                <div className="sr-finish-grid" role="radiogroup" aria-label="Chọn bề mặt lớp sơn">
                  {SHOWROOM_FINISHES.map((fin) => {
                    const active = ui.paintFinish === fin.id;
                    return (
                      <button
                        key={fin.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => engineRef.current?.setPaintFinish(fin.id)}
                        className={cn('sr-finish-card', active && 'is-active')}
                      >
                        <div className="sr-finish-card-head">
                          <strong>{fin.name}</strong>
                          {fin.tag ? <span>{fin.tag}</span> : null}
                        </div>
                        <p>{fin.subtitle}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          ) : null}

          {/* TAB 2: INTERACTIVE EXPERIENCE (DOORS, LIGHTS, DRIVING DEMO) */}
          {activeTab === 'experience' ? (
            <section role="tabpanel">
              <div className="sr-panel-group">
                <div className="sr-group-head">
                  <h2>
                    {hasDoors
                      ? 'Đóng / mở cửa, ca-pô & cốp'
                      : ui.panels.trunk.available
                        ? 'Mở nắp ca-pô & bửng thùng sau'
                        : 'Mở nắp ca-pô khám phá khoang máy'}
                  </h2>
                </div>

                <div className="sr-car-schematic" aria-label="Điều khiển đóng mở các cửa xe">
                  {ui.panels.hood.available ? renderPanelBtn('hood', 'Nắp ca-pô', true) : null}
                  {hasDoors ? (
                    <>
                      {renderPanelBtn('doorFL', 'Cửa lái')}
                      {renderPanelBtn('doorFR', 'Cửa phụ')}
                      {renderPanelBtn('doorRL', 'Sau trái')}
                      {renderPanelBtn('doorRR', 'Sau phải')}
                    </>
                  ) : null}
                  {ui.hasSunroof && ui.panels.sunroof.available
                    ? renderPanelBtn('sunroof', 'Cửa sổ trời', true)
                    : null}
                  {ui.panels.trunk.available
                    ? renderPanelBtn(
                        'trunk',
                        ui.isPickup ? 'Bửng thùng sau' : 'Cốp sau',
                        true,
                      )
                    : null}
                </div>

                {availablePanelCount > 1 ? (
                  <div className="sr-action-pair">
                    <button
                      type="button"
                      className="sr-pill-btn is-primary"
                      onClick={() => engineRef.current?.openAllPanels()}
                    >
                      Mở toàn bộ
                    </button>
                    <button
                      type="button"
                      className="sr-pill-btn is-secondary"
                      onClick={() => engineRef.current?.closeAllPanels()}
                    >
                      Đóng tất cả
                    </button>
                  </div>
                ) : null}

                {!hasDoors ? (
                  <p className="sr-panel-note">
                    Mô hình thân vỏ liền khối — hỗ trợ mở nắp ca-pô xem chi tiết khoang động cơ.
                    Chọn Camry hoặc Fortuner để trải nghiệm mở đủ 4 cửa &amp; cốp xe.
                  </p>
                ) : null}
              </div>

              <div className="sr-panel-group">
                <div className="sr-group-head">
                  <h2>Hệ thống đèn chiếu sáng</h2>
                  <button
                    type="button"
                    className="sr-text-link"
                    onClick={() => engineRef.current?.triggerWelcomeLightShow()}
                  >
                    Đèn chào mừng
                  </button>
                </div>

                <div className="sr-light-grid">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleDrl()}
                    className={cn('sr-light-btn', ui.lights.drl && 'is-active')}
                  >
                    <span className="sr-light-dot is-drl" aria-hidden="true" />
                    <span>Đèn DRL</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.cycleHeadlights()}
                    className={cn('sr-light-btn', ui.lights.headMode > 0 && 'is-active')}
                  >
                    <span className="sr-light-dot is-head" aria-hidden="true" />
                    <span>{headLightLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleBrakeLight()}
                    className={cn('sr-light-btn', ui.lights.brake && 'is-active')}
                  >
                    <span className="sr-light-dot is-brake" aria-hidden="true" />
                    <span>Đèn phanh</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleCabinLight()}
                    className={cn('sr-light-btn', ui.lights.cabin && 'is-active')}
                  >
                    <span className="sr-light-dot is-cabin" aria-hidden="true" />
                    <span>Đèn nội thất</span>
                  </button>
                </div>

                <div className="sr-signal-row" role="group" aria-label="Đèn xi-nhan và cảnh báo">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleTurnSignal('left')}
                    className={cn('sr-sig-btn', ui.lights.turnMode === 'left' && 'is-active')}
                  >
                    <ChevronLeft size={13} aria-hidden="true" />
                    <span>Trái</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleTurnSignal('hazard')}
                    className={cn(
                      'sr-sig-btn is-hazard',
                      ui.lights.turnMode === 'hazard' && 'is-active',
                    )}
                  >
                    <AlertTriangle size={12} aria-hidden="true" />
                    <span>Cảnh báo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleTurnSignal('right')}
                    className={cn('sr-sig-btn', ui.lights.turnMode === 'right' && 'is-active')}
                  >
                    <span>Phải</span>
                    <ChevronRight size={13} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="sr-panel-group">
                <div className="sr-group-head">
                  <h2>Mô phỏng vận hành</h2>
                  <button
                    type="button"
                    className="sr-text-link"
                    onClick={() => engineRef.current?.resetDrive()}
                  >
                    Đưa về dừng
                  </button>
                </div>

                <div className="sr-control-block">
                  <div className="sr-slider-label-row">
                    <span>Tốc độ lăn bánh</span>
                    <span className="sr-num sr-val-chip">{ui.speedKmh} km/h</span>
                  </div>
                  <div className="sr-speed-presets" role="group" aria-label="Chọn tốc độ mô phỏng">
                    {SPEED_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => engineRef.current?.setSpeedKmh(opt.value)}
                        className={cn(
                          'sr-speed-pill sr-num',
                          ui.speedKmh === opt.value && 'is-active',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sr-control-block">
                  <div className="sr-slider-label-row">
                    <label htmlFor="sr-steer-slider">Góc đánh lái (đồng bộ vô-lăng)</label>
                    <span className="sr-num sr-val-chip">{ui.steerDeg}°</span>
                  </div>
                  <input
                    id="sr-steer-slider"
                    type="range"
                    className="sr-range"
                    min={-30}
                    max={30}
                    step={1}
                    value={ui.steerDeg}
                    style={sliderStyle(ui.steerDeg, -30, 30)}
                    onChange={(e) => engineRef.current?.setSteerDeg(Number(e.target.value))}
                  />
                </div>

                <label className="sr-switch-row">
                  <span>Âm thanh mô phỏng (Cửa, Xi-nhan, Động cơ)</span>
                  <input
                    type="checkbox"
                    checked={ui.soundEnabled}
                    onChange={(e) => engineRef.current?.setSoundEnabled(e.target.checked)}
                  />
                </label>
              </div>
            </section>
          ) : null}

          {/* TAB 3: ENVIRONMENT, GUIDED TOURS & 3D EXPLODED STRUCTURE */}
          {activeTab === 'space' ? (
            <section role="tabpanel">
              <div className="sr-panel-group">
                <div className="sr-group-head">
                  <h2>Bối cảnh Showroom</h2>
                </div>
                <div
                  className="sr-env-grid"
                  role="radiogroup"
                  aria-label="Chọn không gian ánh sáng Showroom"
                >
                  {ENV_LIST.map((envId) => {
                    const env = SHOWROOM_ENVS[envId];
                    const active = ui.activeEnv === envId;
                    return (
                      <button
                        key={envId}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => engineRef.current?.applyEnvironment(envId)}
                        className={cn('sr-env-btn', active && 'is-active')}
                      >
                        <span className={cn('sr-env-swatch', `is-${envId}`)} aria-hidden="true" />
                        <span>
                          <strong>{env.label}</strong>
                          <small>{env.subtitle}</small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sr-panel-group">
                <div className="sr-group-head">
                  <h2>Tham quan tự động</h2>
                  <button
                    type="button"
                    className="sr-text-link"
                    onClick={() => engineRef.current?.stopTour()}
                  >
                    Dừng
                  </button>
                </div>

                <div className="sr-tour-list">
                  {SHOWROOM_TOURS.map((tour) => {
                    const active = ui.tour.active && ui.tour.id === tour.id;
                    return (
                      <button
                        key={tour.id}
                        type="button"
                        onClick={() => engineRef.current?.startTour(tour.id)}
                        className={cn('sr-tour-card', active && 'is-active')}
                      >
                        <div>
                          <strong>{tour.title}</strong>
                          <span>{tour.subtitle}</span>
                        </div>
                        <span className="sr-tour-dur sr-num">{tour.durationSec}s</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sr-panel-group">
                <div className="sr-group-head">
                  <h2>Tách kết cấu 3D</h2>
                  <span className="sr-num sr-val-chip">{ui.explodePct}%</span>
                </div>

                <div className="sr-action-single">
                  <button
                    type="button"
                    className="sr-pill-btn is-primary is-full"
                    onClick={() => engineRef.current?.toggleExplodeView()}
                  >
                    <Box size={14} aria-hidden="true" />
                    <span>{ui.explodePct > 45 ? 'Lắp lại nguyên xe' : 'Tách kết cấu 3D'}</span>
                  </button>
                </div>

                <div className="sr-control-block">
                  <label htmlFor="sr-explode-slider" className="sr-only">
                    Mức độ tách rời kết cấu 3D
                  </label>
                  <input
                    id="sr-explode-slider"
                    type="range"
                    className="sr-range"
                    min={0}
                    max={100}
                    step={1}
                    value={ui.explodePct}
                    aria-valuetext={`${ui.explodePct} phần trăm`}
                    style={sliderStyle(ui.explodePct, 0, 100)}
                    onChange={(e) =>
                      engineRef.current?.setExplodeTarget(Number(e.target.value) / 100, false)
                    }
                  />
                </div>

                <label className="sr-switch-row">
                  <span>Bàn xoay trưng bày tự động 360°</span>
                  <input
                    type="checkbox"
                    checked={ui.autoRotate}
                    onChange={(e) => engineRef.current?.setAutoRotate(e.target.checked)}
                  />
                </label>
              </div>
            </section>
          ) : null}
        </div>

        {/* Sticky Customer CTA Footer */}
        <div className="sr-sidebar-footer">
          <div className="sr-footer-price">
            <span>Giá niêm yết từ</span>
            <strong className="sr-num">{ui.activeCar.priceLabel}</strong>
          </div>
          <div className="sr-footer-actions">
            <Link
              to={`/customer/vehicles/${ui.activeCar.modelCode}`}
              className="sr-detail-btn"
              title="Xem cấu hình phiên bản & thông số kỹ thuật"
            >
              Chi tiết
            </Link>
            <Link
              to={`/customer/test-drives?model=${ui.activeCar.modelCode}`}
              className="sr-cta-btn"
            >
              <span>Lái thử</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </aside>
    </div>
  );
}
