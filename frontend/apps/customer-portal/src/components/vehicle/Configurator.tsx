import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Armchair,
  ArrowUpRight,
  Box,
  Check,
  Cog,
  Disc3,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Pause,
  Phone,
  Play,
  RotateCcw,
  RotateCw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ColorOption, VehicleModelDetail } from '../../data/catalog';
import { cn } from '../../lib/cn';
import { formatPriceShort, formatVND, monthlyEstimate } from '../../lib/format';
import { dealer } from '../../data/content';
import { getDevice3DProfile } from '../../lib/deviceTier';
import {
  isSitePreloaderRevealed,
  subscribeSitePreloaderRevealed,
} from '../../lib/sitePreloaderState';
import {
  DETAIL_CAMERA_PRESETS,
  EXTERIOR_CAMERA_PRESETS,
  MODEL_3D_PROFILES,
  PAINT_FINISHES,
  type CameraPresetId,
  type DetailCameraPresetId,
  type PaintFinishId,
} from './configurator3dOptions';
import type { Vehicle3DStageHandle } from './Vehicle3DStage';

const LazyVehicle3DStage = lazy(() =>
  import('./Vehicle3DStage').then((m) => ({ default: m.Vehicle3DStage })),
);

type ViewerMode = 'photo' | '3d';

/** Ưu tiên màu tiêu chuẩn (không phụ phí) làm lựa chọn mặc định. */
const defaultColorCode = (colors: ColorOption[]) =>
  (colors.find((item) => !item.priceDelta) ?? colors[0])?.code ?? '';

function formatDeltaShort(delta: number): string {
  if (!delta) return 'Tiêu chuẩn';
  const mil = delta / 1_000_000;
  return `+${Number.isInteger(mil) ? mil : mil.toFixed(1)} tr`;
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 185;
}

const DETAIL_ICONS: Record<DetailCameraPresetId, typeof Armchair> = {
  interior: Armchair,
  wheel: Disc3,
  engine: Cog,
  lights: Sparkles,
};

export function Configurator({
  model,
  trimId,
  onTrimChange,
}: {
  model: VehicleModelDetail;
  trimId: string;
  onTrimChange: (id: string) => void;
}) {
  const [searchParams] = useSearchParams();
  const requestedColor = searchParams.get('color');
  const trim = model.trims.find((item) => item.id === trimId) ?? model.trims[0];
  const has3DModel = Boolean(MODEL_3D_PROFILES[model.modelCode]);
  const deviceProfile = useMemo(() => getDevice3DProfile(), []);

  // Chế độ mặc định là Hình ảnh; chỉ tự khởi tạo ngầm Model 3D trên Desktop cấu hình cao,
  // máy tầm trung tải khi rê/tập trung vào nút Model 3D, máy yếu/Mobile tải đúng lúc khách bấm!
  const [mode, setMode] = useState<ViewerMode>('photo');
  const [mount3D, setMount3D] = useState(false);
  const [paintFinish, setPaintFinish] = useState<PaintFinishId>('gloss');
  const [autoRotate, setAutoRotate] = useState(true);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('3/4');
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!has3DModel) return;
    if (mode === '3d') {
      setMount3D(true);
      return;
    }
    if (!deviceProfile.autoWarmConfigurator3D) return;

    let timerId = 0;
    const scheduleMount = () => {
      timerId = window.setTimeout(() => setMount3D(true), 280);
    };

    // Chờ màn loading mở màn xong rồi mới âm thầm tải model xe phụ (tránh tranh CPU/GPU lúc loading!)
    if (isSitePreloaderRevealed()) {
      scheduleMount();
      return () => window.clearTimeout(timerId);
    }

    const unsub = subscribeSitePreloaderRevealed(scheduleMount);
    return () => {
      unsub();
      window.clearTimeout(timerId);
    };
  }, [deviceProfile.autoWarmConfigurator3D, has3DModel, mode]);

  const handleIntent3D = () => {
    if (has3DModel && deviceProfile.tier !== 'low') {
      setMount3D(true);
    }
  };

  const stageContainerRef = useRef<HTMLDivElement>(null);
  const stage3DRef = useRef<Vehicle3DStageHandle>(null);

  const [colorCode, setColorCode] = useState(() => {
    if (requestedColor && trim.colors.some((item) => item.code === requestedColor)) {
      return requestedColor;
    }
    return defaultColorCode(trim.colors);
  });

  const color =
    trim.colors.find((item) => item.code === colorCode) ??
    trim.colors.find((item) => !item.priceDelta) ??
    trim.colors[0];

  const [loadedImageSrcs, setLoadedImageSrcs] = useState<string[]>(() =>
    color?.image ? [color.image] : [],
  );

  useEffect(() => {
    if (!color?.image) return;
    setLoadedImageSrcs((prev) => (prev.includes(color.image) ? prev : [...prev, color.image]));
  }, [color?.image]);

  const handleSelectColor = (nextColor: ColorOption) => {
    setColorCode(nextColor.code);
  };

  const selectTrim = (id: string) => {
    const next = model.trims.find((item) => item.id === id);
    if (!next) return;
    onTrimChange(id);
    const keepColor = next.colors.find((c) => c.code === colorCode);
    const nextColor = keepColor ?? next.colors.find((c) => !c.priceDelta) ?? next.colors[0];
    if (nextColor) setColorCode(nextColor.code);
  };

  const handleSelectPreset = (presetId: CameraPresetId) => {
    setActivePreset(presetId);
    // Khi vào góc cận cảnh chi tiết (nội thất / khoang máy / mâm xe / đèn), tạm dừng tự xoay để giữ đúng khung hình
    if (
      presetId === 'interior' ||
      presetId === 'engine' ||
      presetId === 'wheel' ||
      presetId === 'lights'
    ) {
      setAutoRotate(false);
    }
    stage3DRef.current?.setPreset(presetId);
  };

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    const el = stageContainerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if fullscreen is blocked by browser policy
    }
  };

  const factoryPaintCode = defaultColorCode(trim.colors);
  const paintColorDelta = color?.priceDelta ?? 0;
  const totalPrice = trim.price + paintColorDelta;
  const monthly = monthlyEstimate(totalPrice);
  const activePaintFinish =
    PAINT_FINISHES.find((f) => f.id === paintFinish) ?? PAINT_FINISHES[0];

  const canReset =
    color?.code !== factoryPaintCode ||
    (mode === '3d' && (activePreset !== '3/4' || paintFinish !== 'gloss'));

  const handleReset = () => {
    const defaultCol = trim.colors.find((c) => c.code === factoryPaintCode) ?? trim.colors[0];
    if (defaultCol) setColorCode(defaultCol.code);
    if (mode === '3d') {
      setPaintFinish('gloss');
      setActivePreset('3/4');
      setAutoRotate(true);
      stage3DRef.current?.resetCamera();
    }
  };

  // Ảnh studio theo bảng màu dùng cho chế độ Hình ảnh
  const studioImages = useMemo(() => {
    const seen = new Map<string, string>();
    for (const item of model.trims) {
      for (const swatch of item.colors) {
        if (!seen.has(swatch.image)) seen.set(swatch.image, swatch.name);
      }
    }
    return [...seen.entries()].map(([src, name]) => ({ src, name }));
  }, [model.trims]);

  const specValue = (prefix: string) =>
    model.specs.find((s) => s.label.toLowerCase().startsWith(prefix.toLowerCase()))?.value;
  const engineSpec = specValue('Động cơ');
  const gearboxSpec = specValue('Hộp số');

  const activeDetailMeta = DETAIL_CAMERA_PRESETS.find((d) => d.id === activePreset);
  const stage3DHint = activeDetailMeta?.stageHint ?? 'Kéo để xoay · Cuộn để thu phóng';

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_378px] xl:grid-cols-[minmax(0,1fr)_396px] xl:gap-5">
      {/* ================================================================== */}
      {/* LEFT COLUMN: STICKY VISUAL STAGE (PHOTO + SILENT PRELOADED 3D)     */}
      {/* ================================================================== */}
      <div className="lg:sticky lg:top-24">
        <div
          ref={stageContainerRef}
          className={cn(
            'relative overflow-hidden rounded-[28px] border border-line/80 bg-[radial-gradient(90%_80%_at_50%_38%,#ffffff_0%,#f3f5f8_58%,#eaedf2_100%)]',
            isFullscreen
              ? 'h-screen w-screen rounded-none border-none'
              : 'h-[430px] sm:h-[520px] lg:h-[620px]',
          )}
        >
          {/* Lớp 3D âm thầm tải & biên dịch sẵn ngay khi vào trang -> bấm Model 3D hiện tức thì, tắt loop khi ở chế độ Hình ảnh */}
          {has3DModel && mount3D ? (
            <div
              aria-hidden={mode !== '3d'}
              className={cn(
                'absolute inset-0 transition-opacity duration-300',
                mode === '3d'
                  ? 'z-10 opacity-100'
                  : 'pointer-events-none z-0 opacity-0',
              )}
            >
              <Suspense
                fallback={
                  mode === '3d' ? (
                    <div className="flex size-full items-center justify-center">
                      <span
                        aria-label="Đang mở không gian 3D"
                        className="size-7 animate-spin rounded-full border-2 border-ink/15 border-t-ink"
                      />
                    </div>
                  ) : null
                }
              >
                <LazyVehicle3DStage
                  ref={stage3DRef}
                  modelCode={model.modelCode}
                  paintHex={color?.hex ?? '#eef0f2'}
                  paintFinish={paintFinish}
                  autoRotate={autoRotate}
                  active={mode === '3d'}
                  onSwitchToPhoto={() => setMode('photo')}
                />
              </Suspense>
            </div>
          ) : null}

          {/* Lớp Hình ảnh Studio (chỉ tải ảnh màu đang chọn & màu khách đã xem -> tránh tải dồn 5-7 ảnh cùng lúc) */}
          <div
            aria-hidden={mode !== 'photo'}
            className={cn(
              'absolute inset-0 transition-opacity duration-300',
              mode === 'photo'
                ? 'z-10 opacity-100'
                : 'pointer-events-none z-0 opacity-0',
            )}
          >
            {studioImages
              .filter((image) => image.src === color?.image || loadedImageSrcs.includes(image.src))
              .map((image) => (
                <img
                  key={image.src}
                  src={image.src}
                  alt={`${model.name} ${trim.name} màu ${image.name}`}
                  decoding="async"
                  className={cn(
                    'pointer-events-none absolute inset-0 m-auto size-full object-contain px-6 py-12 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-10',
                    image.src === color?.image
                      ? 'scale-100 opacity-100'
                      : 'scale-[0.985] opacity-0',
                  )}
                />
              ))}
          </div>

          {/* TOP-LEFT OVERLAY BAR: Mode Switcher (Hình ảnh | Model 3D) */}
          <div className="pointer-events-none absolute top-4 left-4 z-20 flex flex-wrap items-center gap-2 sm:top-5 sm:left-5">
            <div
              role="radiogroup"
              aria-label="Chế độ xem xe"
              className="pointer-events-auto inline-flex items-center rounded-full border border-ink/10 bg-white/92 p-1 shadow-[0_6px_20px_rgba(10,12,16,0.08)] backdrop-blur-md"
            >
              <button
                type="button"
                role="radio"
                aria-checked={mode === 'photo'}
                onClick={() => setMode('photo')}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-bold transition-all duration-200',
                  mode === 'photo'
                    ? 'bg-ink text-white shadow-xs'
                    : 'text-ink/70 hover:text-ink',
                )}
              >
                <ImageIcon size={13.5} />
                <span>Hình ảnh</span>
              </button>
              {has3DModel ? (
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === '3d'}
                  onMouseEnter={handleIntent3D}
                  onFocus={handleIntent3D}
                  onClick={() => setMode('3d')}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-bold transition-all duration-200',
                    mode === '3d'
                      ? 'bg-ink text-white shadow-xs'
                      : 'text-ink/70 hover:text-ink',
                  )}
                >
                  <Box size={13.5} />
                  <span>Model 3D</span>
                </button>
              ) : null}
            </div>
            {has3DModel ? (
              <Link
                to={`/customer/showroom-3d?model=${model.modelCode}`}
                title="Mở Phòng trưng bày 3D toàn màn hình (mở cửa, đèn pha, lái thử, Tour 360°)"
                className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-ink/10 bg-white/92 px-3.5 py-2 text-[12px] font-bold text-ink shadow-[0_6px_20px_rgba(10,12,16,0.08)] backdrop-blur-md transition-colors hover:border-ink hover:bg-ink hover:text-white"
              >
                <span>Showroom 3D</span>
                <ArrowUpRight size={13.5} />
              </Link>
            ) : null}
          </div>

          {/* TOP-RIGHT OVERLAY BUTTONS: Reset Camera (3D) + Fullscreen */}
          <div className="pointer-events-none absolute top-4 right-4 z-20 flex items-center gap-2 sm:top-5 sm:right-5">
            {mode === '3d' ? (
              <button
                type="button"
                onClick={() => {
                  setActivePreset('3/4');
                  setAutoRotate(true);
                  stage3DRef.current?.resetCamera();
                }}
                aria-label="Đặt lại góc nhìn 3D"
                title="Về góc nhìn 3/4 mặc định"
                className="pointer-events-auto inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-ink/10 bg-white/92 text-ink shadow-[0_6px_20px_rgba(10,12,16,0.08)] backdrop-blur-md transition-transform hover:scale-105 hover:bg-white"
              >
                <RotateCcw size={16} />
              </button>
            ) : null}
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Thu nhỏ toàn màn hình' : 'Xem toàn màn hình'}
              title={isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
              className="pointer-events-auto inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-ink/10 bg-white/92 text-ink shadow-[0_6px_20px_rgba(10,12,16,0.08)] backdrop-blur-md transition-transform hover:scale-105 hover:bg-white"
            >
              {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          </div>

          {/* BOTTOM-CENTER FLOATING PILL (chỉ hiện gợi ý thao tác trong chế độ 3D) */}
          {mode === '3d' ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4 sm:bottom-5">
              <span className="rounded-full border border-ink/10 bg-white/92 px-4 py-1.5 text-[10.5px] font-bold tracking-[0.14em] text-ink/75 uppercase shadow-[0_6px_20px_rgba(10,12,16,0.08)] backdrop-blur-md">
                {stage3DHint}
              </span>
            </div>
          ) : null}
        </div>
      </div>

      {/* ================================================================== */}
      {/* RIGHT COLUMN: 2 BALANCED CARDS (TÙY CHỈNH + GÓC NHÌN & CẤU HÌNH)   */}
      {/* ================================================================== */}
      <aside aria-label="Tùy chỉnh cấu hình xe" className="space-y-4">
        {/* ---------------------------------------------------------------- */}
        {/* CARD 1: TÙY CHỈNH (PHIÊN BẢN + MÀU SƠN + BỀ MẶT SƠN + GÓC NHÌN)  */}
        {/* ---------------------------------------------------------------- */}
        <div className="rounded-[26px] border border-line/85 bg-white p-5 shadow-[0_2px_12px_rgba(10,12,16,0.03)]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[16px] font-extrabold tracking-[-0.02em] text-ink">Tùy chỉnh</h2>
            <button
              type="button"
              disabled={!canReset}
              onClick={handleReset}
              className="inline-flex cursor-pointer items-center gap-1.5 text-[12px] font-semibold text-muted transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
            >
              <RotateCcw size={13} />
              <span>Đặt lại</span>
            </button>
          </div>

          {/* 1. Phiên bản (Trim) — lưới đồng đều theo số phiên bản */}
          <div className="mt-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-[0.14em] text-muted uppercase">
                Phiên bản
              </span>
              <span className="text-[12px] font-semibold text-ink tabular-nums">
                {trim.name} · {trim.year}
              </span>
            </div>
            <div
              className={cn(
                'mt-2.5 grid gap-1.5',
                model.trims.length === 3 ? 'grid-cols-3' : 'grid-cols-2',
              )}
            >
              {model.trims.map((item) => {
                const active = item.id === trim.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectTrim(item.id)}
                    className={cn(
                      'flex cursor-pointer flex-col justify-between rounded-xl border px-2 py-2 text-left transition-all duration-200',
                      active
                        ? 'border-ink bg-ink text-white shadow-xs'
                        : 'border-line bg-white text-ink hover:border-ink/35 hover:bg-mist/60',
                    )}
                  >
                    <span className="truncate text-[11.5px] leading-snug font-bold">{item.name}</span>
                    <span
                      className={cn(
                        'mt-0.5 truncate text-[10.5px] font-medium tabular-nums',
                        active ? 'text-white/75' : 'text-muted',
                      )}
                    >
                      {formatPriceShort(item.price)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Màu sơn ngoại thất chính hãng */}
          <div className="mt-5 border-t border-line/80 pt-5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-bold tracking-[0.14em] text-muted uppercase">
                Màu sơn ngoại thất
              </span>
              <span className="text-[12.5px] font-semibold text-ink">
                {color?.name}{' '}
                <span className="font-normal text-muted">
                  · {formatDeltaShort(paintColorDelta)}
                </span>
              </span>
            </div>
            <div
              className="mt-3 flex flex-wrap items-center gap-2"
              role="radiogroup"
              aria-label="Màu sơn ngoại thất"
            >
              {trim.colors.map((swatch) => {
                const active = swatch.code === color?.code;
                const light = isLightHex(swatch.hex);
                return (
                  <button
                    key={swatch.code}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={`${swatch.name} (${formatDeltaShort(swatch.priceDelta ?? 0)})`}
                    title={`${swatch.name} · ${formatDeltaShort(swatch.priceDelta ?? 0)}`}
                    onClick={() => handleSelectColor(swatch)}
                    className={cn(
                      'relative inline-flex size-9 cursor-pointer items-center justify-center rounded-full border transition-transform duration-200 hover:scale-108',
                      active
                        ? 'scale-105 border-ink ring-2 ring-ink ring-offset-2 ring-offset-white'
                        : 'border-ink/18 hover:border-ink/45',
                    )}
                    style={{ backgroundColor: swatch.hex }}
                  >
                    {active ? (
                      <Check
                        size={14}
                        strokeWidth={3}
                        className={light ? 'text-ink' : 'text-white'}
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* 4 chế độ bề mặt sơn (chỉ hiện trong chế độ Model 3D) */}
            {mode === '3d' ? (
              <div className="mt-4">
                <span className="text-[11px] font-bold tracking-[0.14em] text-muted uppercase">
                  Bề mặt sơn
                </span>
                <div className="mt-2.5 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Bề mặt sơn 3D">
                  {PAINT_FINISHES.map((finish) => {
                    const active = finish.id === paintFinish;
                    return (
                      <button
                        key={finish.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setPaintFinish(finish.id)}
                        className={cn(
                          'cursor-pointer rounded-2xl border px-3 py-2.5 text-left transition-all duration-200',
                          active
                            ? 'border-ink bg-white ring-1 ring-ink'
                            : 'border-line bg-white hover:border-ink/35 hover:bg-mist/40',
                        )}
                      >
                        <div className="flex items-baseline justify-between gap-1.5">
                          <span className="text-[12.5px] font-bold text-ink">{finish.name}</span>
                          {finish.id === 'gloss' ? (
                            <span className="shrink-0 text-[10px] font-semibold text-muted">
                              Mặc định
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-[10.5px] leading-snug text-muted">
                          {finish.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>

          {/* 3. Chế độ Hình ảnh: gợi ý mở Model 3D | Chế độ Model 3D: Gộp trọn bộ Góc nhìn */}
          {mode === 'photo' ? (
            has3DModel ? (
              <div className="mt-5 rounded-2xl border border-line/80 bg-mist/60 p-4">
                <p className="text-[12.5px] leading-relaxed text-ink/80">
                  Chuyển sang <span className="font-bold text-ink">Model 3D</span> để xem 4 bề mặt
                  sơn, xoay xe 360°, mở nắp ca-pô xem khoang máy, quan sát trực tiếp khoang nội
                  thất, mâm xe và cụm đèn.
                </p>
                <button
                  type="button"
                  onClick={() => setMode('3d')}
                  className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[12px] font-bold text-white transition-colors hover:bg-ink-3"
                >
                  <Box size={14} />
                  Khám phá Model 3D
                  <ArrowUpRight size={14} />
                </button>
              </div>
            ) : null
          ) : (
            <div className="mt-5 border-t border-line/80 pt-5">
              {/* Header Góc nhìn + nút Tự xoay */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold tracking-[0.14em] text-muted uppercase">
                  Góc nhìn
                </span>
                <button
                  type="button"
                  aria-pressed={autoRotate}
                  onClick={() => setAutoRotate((prev) => !prev)}
                  className={cn(
                    'inline-flex h-7.5 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-semibold transition-colors',
                    autoRotate
                      ? 'border-ink bg-white text-ink ring-1 ring-ink/15'
                      : 'border-line bg-white text-muted hover:border-ink/40 hover:text-ink',
                  )}
                >
                  {autoRotate ? <Pause size={11.5} /> : <Play size={11.5} />}
                  <span>Tự xoay</span>
                </button>
              </div>

              {/* 5 góc toàn cảnh ngoại thất (1 hàng gọn gàng) */}
              <div
                className="mt-3 flex items-center justify-between gap-1"
                role="group"
                aria-label="Góc toàn cảnh ngoại thất"
              >
                {EXTERIOR_CAMERA_PRESETS.map((preset) => {
                  const active = activePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset.id)}
                      className={cn(
                        'cursor-pointer rounded-full border px-2.5 py-1.5 text-[11.5px] font-semibold whitespace-nowrap transition-colors',
                        active
                          ? 'border-ink bg-ink text-white'
                          : 'border-line bg-white text-ink/80 hover:border-ink/40 hover:bg-mist',
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* 4 góc cận cảnh chi tiết quan trọng */}
              <div className="mt-3.5">
                <span className="text-[10.5px] font-bold tracking-[0.12em] text-muted uppercase">
                  Cận cảnh chi tiết
                </span>
                <div
                  className="mt-2 grid grid-cols-2 gap-2"
                  role="group"
                  aria-label="Góc cận cảnh chi tiết xe"
                >
                  {DETAIL_CAMERA_PRESETS.map((view) => {
                    const Icon = DETAIL_ICONS[view.id];
                    const active = activePreset === view.id;
                    return (
                      <button
                        key={view.id}
                        type="button"
                        onClick={() => handleSelectPreset(view.id)}
                        className={cn(
                          'flex cursor-pointer items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-all duration-200',
                          active
                            ? 'border-ink bg-ink text-white shadow-xs'
                            : 'border-line bg-white text-ink hover:border-ink/35 hover:bg-mist/50',
                        )}
                      >
                        <span
                          className={cn(
                            'inline-flex size-8 shrink-0 items-center justify-center rounded-xl transition-colors',
                            active ? 'bg-white/15 text-white' : 'bg-mist text-ink/80',
                          )}
                        >
                          <Icon size={15} />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[12px] leading-tight font-bold">
                            {view.label}
                          </span>
                          <span
                            className={cn(
                              'mt-0.5 block truncate text-[10.5px] leading-tight',
                              active ? 'text-white/70' : 'text-muted',
                            )}
                          >
                            {view.subtitle}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Thanh điều khiển tinh chỉnh góc máy */}
              <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-line/70 pt-3.5">
                <span className="text-[11px] font-medium text-muted">Điều khiển góc máy</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => stage3DRef.current?.rotateBy(-45)}
                    aria-label="Xoay trái 45 độ"
                    title="Xoay trái 45°"
                    className="inline-flex size-8.5 cursor-pointer items-center justify-center rounded-full border border-line bg-white text-ink transition-colors hover:border-ink hover:bg-mist"
                  >
                    <RotateCcw size={13.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => stage3DRef.current?.rotateBy(45)}
                    aria-label="Xoay phải 45 độ"
                    title="Xoay phải 45°"
                    className="inline-flex size-8.5 cursor-pointer items-center justify-center rounded-full border border-line bg-white text-ink transition-colors hover:border-ink hover:bg-mist"
                  >
                    <RotateCw size={13.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => stage3DRef.current?.zoomBy(0.84)}
                    aria-label="Phóng to"
                    title="Phóng to"
                    className="inline-flex size-8.5 cursor-pointer items-center justify-center rounded-full border border-line bg-white text-ink transition-colors hover:border-ink hover:bg-mist"
                  >
                    <ZoomIn size={13.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => stage3DRef.current?.zoomBy(1.18)}
                    aria-label="Thu nhỏ"
                    title="Thu nhỏ"
                    className="inline-flex size-8.5 cursor-pointer items-center justify-center rounded-full border border-line bg-white text-ink transition-colors hover:border-ink hover:bg-mist"
                  >
                    <ZoomOut size={13.5} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ---------------------------------------------------------------- */}
        {/* CARD 2: CẤU HÌNH CỦA BẠN (TÓM TẮT THỰC TẾ + GIÁ NIÊM YẾT + CTA) */}
        {/* ---------------------------------------------------------------- */}
        <div className="rounded-[26px] border border-line/85 bg-white p-5 shadow-[0_2px_12px_rgba(10,12,16,0.03)]">
          <h2 className="text-[16px] font-extrabold tracking-[-0.02em] text-ink">
            Cấu hình của bạn
          </h2>

          <dl className="mt-4 space-y-2.5 text-[13px]">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Phiên bản</dt>
              <dd className="font-semibold text-ink">
                {trim.name} · {trim.year}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Màu sơn</dt>
              <dd className="inline-flex items-center gap-2 font-semibold text-ink">
                <span
                  className="size-2.5 rounded-full border border-ink/20"
                  style={{ backgroundColor: color?.hex }}
                />
                <span>
                  {color?.name}
                  {mode === '3d' ? (
                    <span className="font-normal text-muted"> · {activePaintFinish.name}</span>
                  ) : null}
                </span>
              </dd>
            </div>
            {engineSpec ? (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Động cơ</dt>
                <dd className="truncate font-semibold text-ink">{engineSpec}</dd>
              </div>
            ) : null}
            {gearboxSpec ? (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Hộp số</dt>
                <dd className="font-semibold text-ink">{gearboxSpec}</dd>
              </div>
            ) : null}
          </dl>

          {/* Hộp tóm tắt giá chuẩn showroom */}
          <div className="mt-5 rounded-2xl bg-[#f5f6f8] p-4">
            <div className="space-y-1.5 text-[12.5px]">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Giá niêm yết gốc</span>
                <span className="font-semibold text-ink/80 tabular-nums">
                  {formatVND(trim.price)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Phụ phí màu sơn</span>
                <span className="font-semibold text-ink/80 tabular-nums">
                  {paintColorDelta > 0 ? `+${formatVND(paintColorDelta)}` : 'Tiêu chuẩn'}
                </span>
              </div>
            </div>

            <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-line/80 pt-3">
              <span className="text-[13.5px] font-bold text-ink">Tổng dự kiến</span>
              <span className="text-[21px] leading-none font-extrabold tracking-tight text-ink tabular-nums">
                {formatVND(totalPrice)}
              </span>
            </div>

            <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
              Trả góp từ <span className="font-semibold text-ink">{formatVND(monthly)}/tháng</span>{' '}
              (vay 80%, 84 tháng). Giá đã gồm VAT, chưa gồm chi phí lăn bánh tại Đồng Nai.
            </p>
          </div>

          {/* Primary & Secondary CTAs */}
          <div className="mt-4 space-y-2.5">
            <Link
              to={`/customer/test-drives?model=${model.modelCode}`}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-ink px-5 text-[13.5px] font-bold text-white transition-colors hover:bg-ink-3"
            >
              Đặt lịch lái thử
              <ArrowUpRight size={16} />
            </Link>
            <a
              href={dealer.hotlineHref}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-ink/18 bg-white px-5 text-[13px] font-semibold text-ink transition-colors hover:border-ink hover:bg-mist"
            >
              <Phone size={15} />
              Nhận báo giá chi tiết · 1900 6868
            </a>
          </div>
        </div>
      </aside>
    </div>
  );
}
