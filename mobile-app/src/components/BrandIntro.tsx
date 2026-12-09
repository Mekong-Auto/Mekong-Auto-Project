import { Image } from 'expo-image';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { FONTS } from '../theme/tokens';

const EMBLEM_DARK = require('../../assets/images/brand/emblem-dark.webp');

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * Exact 6 vector contours extracted pixel-for-pixel from emblem-dark.webp (260x182):
 * C0 & C1 = Car roofline & hood silhouette; C2..C5 = 3D "M" & sweeping highway speed-lanes.
 */
const VB_W = 260;
const VB_H = 182;

const EMBLEM_STROKES: readonly { d: string; length: number; start: number; end: number }[] = [
  {
    // Main car roofline silhouette
    d: 'M112.0 1.0 L141.0 1.0 L153.0 3.0 L182.0 12.0 L207.0 23.0 L242.0 26.0 L254.0 29.0 L254.0 32.0 L252.0 36.0 L247.0 36.0 L241.0 32.0 L219.0 28.0 L148.0 27.0 L165.0 23.0 L180.0 22.0 L180.0 20.0 L155.0 10.0 L133.0 6.0 L105.0 7.0 L84.0 13.0 L75.0 18.0 L72.0 18.0 L71.0 20.0 L63.0 20.0 L71.0 14.0 L84.0 8.0 Z',
    length: 470,
    start: 0.0,
    end: 0.72,
  },
  {
    // Front hood arc
    d: 'M45.0 22.0 L93.0 24.0 L119.0 28.0 L36.0 28.0 L17.0 32.0 L15.0 34.0 L7.0 36.0 L8.0 34.0 L19.0 28.0 Z',
    length: 230,
    start: 0.14,
    end: 0.68,
  },
  {
    // Upper 3D letter M main body
    d: 'M73.0 49.0 L109.0 50.0 L128.0 89.0 L129.0 94.0 L133.0 92.0 L146.0 78.0 L148.0 78.0 L159.0 66.0 L161.0 66.0 L170.0 56.0 L172.0 56.0 L178.0 50.0 L241.0 49.0 L241.0 52.0 L232.0 76.0 L198.0 80.0 L164.0 88.0 L124.0 103.0 L96.0 118.0 L93.0 118.0 L91.0 111.0 L86.0 104.0 L70.0 133.0 L66.0 134.0 L65.0 136.0 L61.0 137.0 L60.0 139.0 L56.0 140.0 L55.0 142.0 L38.0 152.0 L36.0 155.0 L31.0 157.0 L29.0 160.0 L24.0 162.0 L22.0 165.0 L20.0 165.0 L18.0 168.0 L16.0 168.0 L14.0 171.0 L12.0 171.0 L2.0 179.0 L64.0 56.0 L67.0 52.0 Z',
    length: 676,
    start: 0.04,
    end: 0.92,
  },
  {
    // Sweeping highway lane 1
    d: 'M238.0 80.0 L244.0 80.0 L241.0 82.0 L211.0 87.0 L179.0 98.0 L175.0 98.0 L136.0 116.0 L135.0 118.0 L131.0 119.0 L130.0 121.0 L124.0 123.0 L123.0 125.0 L107.0 134.0 L101.0 140.0 L96.0 142.0 L92.0 147.0 L86.0 150.0 L57.0 178.0 L56.0 181.0 L17.0 181.0 L40.0 162.0 L45.0 160.0 L51.0 154.0 L53.0 154.0 L75.0 138.0 L121.0 113.0 L124.0 113.0 L149.0 101.0 L176.0 92.0 L210.0 84.0 Z',
    length: 514,
    start: 0.22,
    end: 0.96,
  },
  {
    // Right leg of M
    d: 'M224.0 91.0 L225.0 95.0 L220.0 106.0 L196.0 180.0 L149.0 181.0 L171.0 118.0 L188.0 106.0 Z',
    length: 268,
    start: 0.36,
    end: 0.98,
  },
  {
    // Sweeping highway lane 2
    d: 'M194.0 96.0 L197.0 97.0 L194.0 97.0 L171.0 109.0 L170.0 111.0 L159.0 117.0 L157.0 120.0 L155.0 120.0 L152.0 124.0 L150.0 124.0 L145.0 130.0 L143.0 130.0 L119.0 157.0 L106.0 181.0 L72.0 181.0 L78.0 171.0 L102.0 147.0 L104.0 147.0 L108.0 142.0 L110.0 142.0 L124.0 130.0 L147.0 117.0 L148.0 115.0 L160.0 109.0 L163.0 109.0 L164.0 107.0 Z',
    length: 321,
    start: 0.3,
    end: 1.0,
  },
];

// 25 sampled points along the main M contour and roofline for the glowing pen-tip light dots
const TIP_STEPS = Array.from({ length: 25 }, (_, i) => i / 24);
const ROOF_TIP_X = [
  112.0, 131.6, 151.0, 169.8, 188.2, 206.1, 225.5, 244.9, 249.2, 231.0, 211.7, 192.1, 172.5,
  152.9, 162.2, 180.0, 162.1, 143.3, 123.9, 104.3, 85.5, 68.5, 74.7, 93.0, 112.0,
];
const ROOF_TIP_Y = [
  1.0, 1.0, 2.7, 8.2, 14.7, 22.6, 24.6, 26.7, 36.0, 30.2, 27.9, 27.6, 27.3,
  27.1, 23.6, 20.3, 12.8, 7.9, 6.3, 7.2, 12.6, 20.0, 12.3, 5.7, 1.0,
];
const M_TIP_X = [
  73.0, 101.1, 117.9, 129.0, 149.7, 169.3, 194.6, 222.7, 238.6, 222.7, 194.8, 167.4, 140.9,
  115.1, 92.1, 78.4, 60.9, 38.0, 17.0, 5.9, 18.6, 31.3, 43.9, 56.6, 73.0,
];
const M_TIP_Y = [
  49.0, 49.8, 68.2, 93.9, 76.2, 56.8, 49.7, 49.3, 58.4, 77.1, 80.7, 87.2, 96.6,
  107.7, 114.7, 117.7, 137.2, 152.0, 168.0, 171.2, 146.1, 120.9, 95.8, 70.7, 49.0,
];

const EASE_DRAW = Easing.bezier(0.32, 0.04, 0.2, 1);
const EASE_OUT_EXPO = Easing.bezier(0.16, 1, 0.3, 1);
const EASE_EXIT = Easing.inOut(Easing.cubic);

function DrawnStrokePath({
  d,
  length,
  start,
  end,
  drawProgress,
}: {
  d: string;
  length: number;
  start: number;
  end: number;
  drawProgress: SharedValue<number>;
}) {
  const animatedProps = useAnimatedProps(() => {
    const local = interpolate(drawProgress.get(), [start, end], [0, 1], Extrapolation.CLAMP);
    return {
      strokeDashoffset: length * (1 - local),
    };
  });

  return (
    <AnimatedPath
      d={d}
      fill="none"
      stroke="#FFFFFF"
      strokeWidth={2.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={length}
      animatedProps={animatedProps}
    />
  );
}

function PenTipDot({
  drawProgress,
  start,
  end,
  xs,
  ys,
}: {
  drawProgress: SharedValue<number>;
  start: number;
  end: number;
  xs: number[];
  ys: number[];
}) {
  const outerProps = useAnimatedProps(() => {
    const t = interpolate(drawProgress.get(), [start, end], [0, 1], Extrapolation.CLAMP);
    const cx = interpolate(t, TIP_STEPS, xs, Extrapolation.CLAMP);
    const cy = interpolate(t, TIP_STEPS, ys, Extrapolation.CLAMP);
    const visible = t > 0.01 && t < 0.99 ? 0.34 : 0;
    return { cx, cy, opacity: visible };
  });

  const coreProps = useAnimatedProps(() => {
    const t = interpolate(drawProgress.get(), [start, end], [0, 1], Extrapolation.CLAMP);
    const cx = interpolate(t, TIP_STEPS, xs, Extrapolation.CLAMP);
    const cy = interpolate(t, TIP_STEPS, ys, Extrapolation.CLAMP);
    const visible = t > 0.01 && t < 0.99 ? 1 : 0;
    return { cx, cy, opacity: visible };
  });

  return (
    <G>
      <AnimatedCircle r={11} fill="#FFFFFF" animatedProps={outerProps} />
      <AnimatedCircle r={3.8} fill="#FFFFFF" animatedProps={coreProps} />
    </G>
  );
}

/**
 * Video 1 Studio Launch Intro:
 * 1. Architectural dark grid (#0A0B0E), zero static square frame.
 * 2. White SVG strokes + glowing pen-tip light dots trace the exact Mekong Auto M + roofline contour.
 * 3. Official Mekong Auto emblem fills in seamlessly while ALL white trace outlines vanish to 0 opacity.
 * 4. Clean typographic wordmark ("MekongAuto") + tagline rises underneath (no duplicate emblem).
 * 5. Zoom-through portal scale reveal into Welcome screen.
 */
export function BrandIntro({ onFinish }: { onFinish: () => void }) {
  const reducedMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const finishedRef = useRef(false);

  const stageOpacity = useSharedValue(1);
  const stageScale = useSharedValue(1);
  const gridOpacity = useSharedValue(0);
  const drawProgress = useSharedValue(0);
  const strokeLayerOpacity = useSharedValue(1);
  const emblemFillOpacity = useSharedValue(0);
  const emblemFillScale = useSharedValue(0.985);
  const wordmarkOpacity = useSharedValue(0);
  const wordmarkY = useSharedValue(14);
  const subOpacity = useSharedValue(0);
  const subY = useSharedValue(8);

  const completeOnce = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish();
  };

  useEffect(() => {
    if (reducedMotion) {
      gridOpacity.set(0.35);
      strokeLayerOpacity.set(0);
      emblemFillOpacity.set(1);
      emblemFillScale.set(1);
      wordmarkOpacity.set(1);
      wordmarkY.set(0);
      subOpacity.set(1);
      subY.set(0);
      stageOpacity.set(
        withDelay(
          520,
          withTiming(0, { duration: 220 }, (finished) => {
            if (finished) runOnJS(completeOnce)();
          }),
        ),
      );
      return;
    }

    // 0.00s: Subtle dark architectural grid fades in
    gridOpacity.set(withTiming(1, { duration: 420, easing: EASE_OUT_EXPO }));

    // 0.08s – 1.32s: Real vector stroke drawing of the Mekong Auto emblem + glowing pen tips
    drawProgress.set(
      withDelay(80, withTiming(1, { duration: 1240, easing: EASE_DRAW })),
    );

    // 1.08s – 1.48s: Real logo fills in seamlessly while ALL white trace strokes vanish completely to 0
    emblemFillOpacity.set(
      withDelay(1080, withTiming(1, { duration: 420, easing: EASE_OUT_EXPO })),
    );
    emblemFillScale.set(
      withDelay(1080, withTiming(1, { duration: 420, easing: EASE_OUT_EXPO })),
    );
    strokeLayerOpacity.set(
      withDelay(1100, withTiming(0, { duration: 340, easing: Easing.out(Easing.quad) })),
    );

    // 1.42s – 2.25s: Clean MekongAuto wordmark + tagline stagger underneath (no duplicate icon)
    wordmarkOpacity.set(
      withDelay(1420, withTiming(1, { duration: 400, easing: EASE_OUT_EXPO })),
    );
    wordmarkY.set(
      withDelay(1420, withTiming(0, { duration: 440, easing: EASE_OUT_EXPO })),
    );
    subOpacity.set(
      withDelay(1620, withTiming(1, { duration: 340, easing: EASE_OUT_EXPO })),
    );
    subY.set(
      withDelay(1620, withTiming(0, { duration: 380, easing: EASE_OUT_EXPO })),
    );

    // 2.25s – 2.68s: Smooth, gentle ease-in-out fade (zero harsh over-zoom or edge cropping)
    stageScale.set(
      withDelay(2250, withTiming(1.04, { duration: 420, easing: EASE_EXIT })),
    );
    stageOpacity.set(
      withDelay(
        2250,
        withTiming(0, { duration: 420, easing: EASE_EXIT }, (finished) => {
          if (finished) runOnJS(completeOnce)();
        }),
      ),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);

  const handleSkip = () => {
    if (finishedRef.current) return;
    stageOpacity.set(
      withTiming(0, { duration: 200, easing: EASE_EXIT }, (finished) => {
        if (finished) runOnJS(completeOnce)();
      }),
    );
  };

  const stageStyle = useAnimatedStyle(() => ({
    opacity: stageOpacity.get(),
    transform: [{ scale: stageScale.get() }],
  }));

  const gridStyle = useAnimatedStyle(() => ({
    opacity: gridOpacity.get(),
  }));

  const strokeWrapStyle = useAnimatedStyle(() => ({
    opacity: strokeLayerOpacity.get(),
  }));

  const emblemFillStyle = useAnimatedStyle(() => ({
    opacity: emblemFillOpacity.get(),
    transform: [{ scale: emblemFillScale.get() }],
  }));

  const wordmarkStyle = useAnimatedStyle(() => ({
    opacity: wordmarkOpacity.get(),
    transform: [{ translateY: wordmarkY.get() }],
  }));

  const subStyle = useAnimatedStyle(() => ({
    opacity: subOpacity.get(),
    transform: [{ translateY: subY.get() }],
  }));

  const gridStep = 64;
  const cols = Math.ceil(width / gridStep) + 1;
  const rows = Math.ceil(height / gridStep) + 1;

  // Emblem display box matching exact 260:182 ratio
  const emblemW = 148;
  const emblemH = Math.round((emblemW * VB_H) / VB_W);

  return (
    <View style={styles.overlay}>
      <Pressable
        style={styles.pressFill}
        onPress={handleSkip}
        accessibilityRole="button"
        accessibilityLabel="Bỏ qua màn hình mở đầu"
      >
        {/* Subtle studio architectural grid */}
        <Animated.View style={[StyleSheet.absoluteFill, gridStyle]} pointerEvents="none">
          {Array.from({ length: cols }).map((_, idx) => (
            <View key={`v-${idx}`} style={[styles.gridV, { left: idx * gridStep }]} />
          ))}
          {Array.from({ length: rows }).map((_, idx) => (
            <View key={`h-${idx}`} style={[styles.gridH, { top: idx * gridStep }]} />
          ))}
        </Animated.View>

        <Animated.View style={[styles.centerStage, stageStyle]}>
          {/* Emblem stage */}
          <View style={[styles.emblemStage, { width: emblemW, height: emblemH }]}>
            {/* Filled real official Mekong Auto emblem (appears seamlessly when trace completes) */}
            <Animated.View style={[StyleSheet.absoluteFill, emblemFillStyle]}>
              <Image
                source={EMBLEM_DARK}
                style={styles.emblemImg}
                contentFit="contain"
                accessible={false}
              />
            </Animated.View>

            {/* White vector stroke drawing layer — aligned 1:1 with emblem, fades cleanly to 0 once filled */}
            <Animated.View style={[styles.svgOverflow, strokeWrapStyle]} pointerEvents="none">
              <Svg
                width={emblemW + 16}
                height={emblemH + 16}
                viewBox={`${-(8 * VB_W) / emblemW} ${-(8 * VB_H) / emblemH} ${VB_W + (16 * VB_W) / emblemW} ${VB_H + (16 * VB_H) / emblemH}`}
              >
                {EMBLEM_STROKES.map((stroke, idx) => (
                  <DrawnStrokePath
                    key={idx}
                    d={stroke.d}
                    length={stroke.length}
                    start={stroke.start}
                    end={stroke.end}
                    drawProgress={drawProgress}
                  />
                ))}
                <PenTipDot
                  drawProgress={drawProgress}
                  start={0.0}
                  end={0.72}
                  xs={ROOF_TIP_X}
                  ys={ROOF_TIP_Y}
                />
                <PenTipDot
                  drawProgress={drawProgress}
                  start={0.04}
                  end={0.92}
                  xs={M_TIP_X}
                  ys={M_TIP_Y}
                />
              </Svg>
            </Animated.View>
          </View>

          {/* Clean typographic wordmark (NO duplicate emblem) */}
          <Animated.View style={[styles.wordmarkRow, wordmarkStyle]}>
            <Text style={styles.wordmarkWhite} maxFontSizeMultiplier={1.15}>
              Mekong
            </Text>
            <Text style={styles.wordmarkCobalt} maxFontSizeMultiplier={1.15}>
              Auto
            </Text>
          </Animated.View>

          <Animated.Text style={[styles.tagline, subStyle]} maxFontSizeMultiplier={1.15}>
            Hệ thống vận hành đại lý 3S chính hãng
          </Animated.Text>
        </Animated.View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#0A0B0E',
    zIndex: 40,
  },
  pressFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255, 255, 255, 0.045)',
  },
  gridH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255, 255, 255, 0.045)',
  },
  centerStage: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  emblemStage: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
    overflow: 'visible',
  },
  svgOverflow: {
    position: 'absolute',
    left: -8,
    top: -8,
    right: -8,
    bottom: -8,
  },
  emblemImg: {
    width: '100%',
    height: '100%',
  },
  wordmarkRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
  },
  wordmarkWhite: {
    fontFamily: FONTS.extraBold,
    fontSize: 31,
    lineHeight: 37,
    letterSpacing: -0.9,
    color: '#FFFFFF',
  },
  wordmarkCobalt: {
    fontFamily: FONTS.extraBold,
    fontSize: 31,
    lineHeight: 37,
    letterSpacing: -0.9,
    color: '#2563EB',
  },
  tagline: {
    marginTop: 8,
    fontFamily: FONTS.medium,
    fontSize: 13,
    lineHeight: 19,
    letterSpacing: 0.15,
    color: '#71717A',
    textAlign: 'center',
  },
});
