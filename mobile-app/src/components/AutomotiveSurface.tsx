// src/components/AutomotiveSurface.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import React, { useEffect, useState, type PropsWithChildren } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { AUTOMOTIVE, COLORS, FONTS, RADIUS, SHADOWS, SPACING, STAFF_CONTENT } from '../theme/tokens';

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

export interface DockTabItem<T extends string = string> {
  readonly id: T;
  readonly label: string;
  readonly icon: keyof typeof Ionicons.glyphMap;
}

/**
 * Studio-grade FloatingDock tab bar with Reanimated 4 spring-gliding Obsidian indicator pill.
 */
export function AnimatedDockTabs<T extends string>({
  tabs,
  activeId,
  onSelect,
}: {
  tabs: readonly DockTabItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
}) {
  const reducedMotion = useReducedMotion();
  const [barWidth, setBarWidth] = useState(0);
  const activeIndex = Math.max(0, tabs.findIndex((t) => t.id === activeId));
  const slotWidth = barWidth > 0 ? (barWidth - SPACING.xs * 2) / tabs.length : 0;
  const indicatorX = useSharedValue(0);

  useEffect(() => {
    if (slotWidth <= 0) return;
    const target = activeIndex * slotWidth;
    if (reducedMotion) {
      indicatorX.set(target);
      return;
    }
    indicatorX.set(withSpring(target, { duration: 280, dampingRatio: 0.86 }));
  }, [activeIndex, indicatorX, reducedMotion, slotWidth]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.get() }],
  }));

  return (
    <View
      style={styles.tabBar}
      accessibilityRole="tablist"
      onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
    >
      {slotWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.slidingSlot,
            { width: slotWidth },
            pillStyle,
          ]}
        >
          <View style={styles.slidingPill} />
        </Animated.View>
      )}
      {tabs.map(({ id, label, icon }) => {
        const selected = activeId === id;
        return (
          <TouchableOpacity
            key={id}
            style={styles.tabItem}
            onPress={() => onSelect(id)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={label}
          >
            <View style={styles.tabIcon}>
              <Ionicons
                name={icon}
                size={19}
                color={selected ? COLORS.white : AUTOMOTIVE.steel}
                accessible={false}
              />
            </View>
            <Text
              style={[styles.tabText, selected && styles.tabTextActive]}
              maxFontSizeMultiplier={1.2}
              numberOfLines={1}
            >
              {label}
            </Text>
          </TouchableOpacity>
        );
      })}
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
  tabBar: {
    flexDirection: 'row',
    position: 'relative',
    paddingHorizontal: SPACING.xs,
    paddingVertical: SPACING.xs,
  },
  slidingSlot: {
    position: 'absolute',
    left: SPACING.xs,
    top: SPACING.xs + 4,
    alignItems: 'center',
  },
  slidingPill: {
    width: 48,
    height: 32,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.ink,
  },
  tabItem: {
    flex: 1,
    minHeight: 58,
    gap: 3,
    paddingVertical: SPACING.xs,
    paddingHorizontal: 2,
    alignItems: 'center',
    zIndex: 1,
  },
  tabIcon: {
    minWidth: 48,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
  },
  tabText: {
    textAlign: 'center',
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 16,
    color: AUTOMOTIVE.steel,
  },
  tabTextActive: {
    color: COLORS.ink,
    fontFamily: FONTS.bold,
  },
});
