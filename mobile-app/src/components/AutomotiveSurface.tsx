import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { PropsWithChildren } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AUTOMOTIVE, SHADOWS, SPACING, STAFF_CONTENT } from '../theme/tokens';

const nativeGlass = Platform.OS === 'ios' && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();
const webBlur = Platform.OS === 'web'
  ? ({ backdropFilter: 'blur(18px)' } as ViewStyle)
  : undefined;

export function AutomotiveBackdrop() {
  return <View pointerEvents="none" style={styles.backdrop} />;
}

export function VehicleStage({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.vehicleStage, style]}>{children}</View>;
}

export function FloatingDock({ children }: PropsWithChildren) {
  return (
    <View style={styles.dockFrame}>
      <View style={styles.dockShadow}>
        <View style={styles.dock}>
          {nativeGlass
            ? <GlassView style={styles.dockMaterial} glassEffectStyle="regular" colorScheme="light" pointerEvents="none" />
            : <View style={[styles.dockMaterial, styles.glassFallback, webBlur]} pointerEvents="none" />}
          {children}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: AUTOMOTIVE.canvas, backgroundImage: AUTOMOTIVE.surfaceGradient },
  vehicleStage: {
    backgroundColor: AUTOMOTIVE.stage,
    backgroundImage: AUTOMOTIVE.stageGradient,
    borderRadius: AUTOMOTIVE.panelRadius,
    overflow: 'hidden',
  },
  dockFrame: { ...STAFF_CONTENT, marginTop: 'auto', paddingHorizontal: SPACING.lg, paddingTop: SPACING.xs, paddingBottom: SPACING.sm },
  dockShadow: { borderRadius: AUTOMOTIVE.panelRadius, ...SHADOWS.floating },
  dock: {
    borderRadius: AUTOMOTIVE.panelRadius, overflow: 'hidden',
    borderWidth: 1, borderColor: AUTOMOTIVE.border, borderTopColor: AUTOMOTIVE.glassHighlight,
  },
  dockMaterial: { ...StyleSheet.absoluteFill, borderRadius: AUTOMOTIVE.panelRadius },
  glassFallback: { backgroundColor: AUTOMOTIVE.glass },
});
