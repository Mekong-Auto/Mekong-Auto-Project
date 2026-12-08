import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet } from 'react-native';
import { AUTOMOTIVE, COLORS } from '../theme/tokens';
import { MekongBrand } from './StaffShell';

const CIRCLE_SIZE = 96;
const DOT_SIZE = 11;
const nativeMotion = Platform.OS !== 'web';

export function BrandIntro({ onFinish }: { onFinish: () => void }) {
  const [viewport, setViewport] = useState<{ width: number; height: number }>();
  const { width, height } = viewport ?? { width: 0, height: 0 };
  const laidOut = width > 0 && height > 0;
  const coverDiameter = Math.hypot(width, height) + 24;
  const [drop] = useState(() => new Animated.Value(0));
  const [spread] = useState(() => new Animated.Value(0));
  const [logo] = useState(() => new Animated.Value(0));
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!laidOut) return;

    const sequence = Animated.sequence([
      Animated.timing(drop, {
        toValue: 1, duration: 350, easing: Easing.in(Easing.quad), useNativeDriver: nativeMotion,
      }),
      Animated.parallel([
        Animated.timing(spread, {
          toValue: 1, duration: 580, easing: Easing.out(Easing.cubic), useNativeDriver: nativeMotion,
        }),
        Animated.sequence([
          Animated.delay(240),
          Animated.timing(logo, {
            toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: nativeMotion,
          }),
        ]),
      ]),
      Animated.delay(650),
      Animated.timing(opacity, {
        toValue: 0, duration: 390, easing: Easing.inOut(Easing.quad), useNativeDriver: nativeMotion,
      }),
    ]);
    sequence.start(({ finished }) => { if (finished) onFinish(); });
    return () => sequence.stop();
  }, [drop, laidOut, logo, onFinish, opacity, spread]);

  return (
    <Animated.View onLayout={({ nativeEvent: { layout } }) => setViewport(layout)} style={[styles.overlay, { opacity }]}>
      <Animated.View
        pointerEvents="none"
        style={[styles.center, {
          opacity: laidOut ? 1 : 0,
          transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-height * 0.4, 0] }) }],
        }]}
      >
        <Animated.View style={[styles.circle, {
          transform: [{ scale: spread.interpolate({
            inputRange: [0, 1], outputRange: [DOT_SIZE / CIRCLE_SIZE, coverDiameter / CIRCLE_SIZE],
          }) }],
        }]} />
        <Animated.View style={[styles.dot, {
          opacity: spread.interpolate({ inputRange: [0, 0.2], outputRange: [1, 0], extrapolate: 'clamp' }),
        }]} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.center, {
        opacity: logo,
        transform: [{ translateY: logo.interpolate({ inputRange: [0, 1], outputRange: [9, 0] }) }],
      }]}>
        <MekongBrand width={Math.min(232, width * 0.61)} tintColor={COLORS.white} />
      </Animated.View>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button"
        accessibilityLabel="Bỏ qua hoạt ảnh mở đầu" onPress={onFinish} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, overflow: 'hidden', backgroundColor: AUTOMOTIVE.authBackground },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  circle: {
    width: CIRCLE_SIZE, height: CIRCLE_SIZE, borderRadius: CIRCLE_SIZE / 2,
    backgroundColor: AUTOMOTIVE.midnight, backgroundImage: AUTOMOTIVE.darkStageGradient,
  },
  dot: {
    position: 'absolute', top: '50%', left: '50%', marginTop: -DOT_SIZE / 2, marginLeft: -DOT_SIZE / 2,
    width: DOT_SIZE, height: DOT_SIZE, borderRadius: DOT_SIZE / 2, backgroundColor: COLORS.brand300,
  },
});
