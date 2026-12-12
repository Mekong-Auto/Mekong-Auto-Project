// src/components/AutomotiveSurface.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState, type PropsWithChildren } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { AUTOMOTIVE, COLORS, FONTS, MOTION, RADIUS, SHADOWS, SPACING, STAFF_CONTENT } from '../theme/tokens';
import { hapticSelection } from '../utils/haptics';

export function AutomotiveBackdrop() {
  return <View pointerEvents="none" style={styles.backdrop} />;
}

export function VehicleStage({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.vehicleStage, style]}>{children}</View>;
}

/**
 * Authentic Vietnamese License Plate badge — crisp double-framed metal plate typography.
 */
export function LicensePlateBadge({
  plate,
  compact = false,
}: {
  plate: string;
  compact?: boolean;
}) {
  return (
    <View style={[styles.plateOuter, compact && styles.plateOuterCompact]}>
      <View style={[styles.plateInner, compact && styles.plateInnerCompact]}>
        <Text
          selectable
          style={[styles.plateText, compact && styles.plateTextCompact]}
          maxFontSizeMultiplier={1.2}
          numberOfLines={1}
        >
          {plate}
        </Text>
      </View>
    </View>
  );
}

/**
 * Floating Matte Obsidian Cockpit Dock — visually bookends the Obsidian Canopy above
 * and lifts cleanly off the Warm Porcelain daylight canvas.
 */
export function FloatingDock({ children }: PropsWithChildren) {
  return (
    <View style={styles.dockFrame}>
      <View style={styles.dockShadow}>
        <View style={styles.dock}>{children}</View>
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
 * Studio-grade Obsidian FloatingDock tab bar with a full-slot Reanimated 4
 * spring-gliding Luminous Alabaster capsule.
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
  const slotWidth = barWidth > 0 ? (barWidth - 10) / tabs.length : 0;
  const indicatorX = useSharedValue(0);

  useEffect(() => {
    if (slotWidth <= 0) return;
    const target = activeIndex * slotWidth;
    if (reducedMotion) {
      indicatorX.set(target);
      return;
    }
    indicatorX.set(withSpring(target, { duration: 300, dampingRatio: 0.82 }));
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
            activeOpacity={0.82}
            onPress={() => {
              if (!selected) hapticSelection();
              onSelect(id);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={label}
          >
            <Ionicons
              name={icon}
              size={18}
              color={selected ? COLORS.ink : '#A1A1AA'}
              accessible={false}
            />
            <Text
              style={[styles.tabText, selected && styles.tabTextActive]}
              maxFontSizeMultiplier={1.18}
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

export interface SegmentOption<T extends string = string> {
  readonly key: T;
  readonly label: string;
  readonly count?: number;
}

/**
 * Spring-gliding Obsidian segmented control for operational sub-tabs and filters.
 */
export function SlidingSegmentControl<T extends string>({
  options,
  activeKey,
  onSelect,
  style,
}: {
  options: readonly SegmentOption<T>[];
  activeKey: T;
  onSelect: (key: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const reducedMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const activeIndex = Math.max(0, options.findIndex((opt) => opt.key === activeKey));
  const slotWidth = trackWidth > 0 ? (trackWidth - 8) / options.length : 0;
  const slideX = useSharedValue(0);

  useEffect(() => {
    if (slotWidth <= 0) return;
    const target = activeIndex * slotWidth;
    if (reducedMotion) {
      slideX.set(target);
      return;
    }
    slideX.set(withSpring(target, { duration: 260, dampingRatio: 0.85 }));
  }, [activeIndex, reducedMotion, slideX, slotWidth]);

  const activePillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: slideX.get() }],
  }));

  return (
    <View
      accessibilityRole="tablist"
      style={[styles.segmentTrack, style]}
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
    >
      {slotWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.segmentIndicator,
            { width: slotWidth },
            activePillStyle,
          ]}
        />
      )}
      {options.map((opt) => {
        const selected = opt.key === activeKey;
        return (
          <TouchableOpacity
            key={opt.key}
            activeOpacity={0.8}
            accessibilityRole="tab"
            accessibilityLabel={
              opt.count !== undefined ? `${opt.label}, ${opt.count} mục` : opt.label
            }
            accessibilityState={{ selected }}
            style={styles.segmentItem}
            onPress={() => {
              hapticSelection();
              onSelect(opt.key);
            }}
          >
            {opt.count !== undefined ? (
              <View style={styles.segmentCountStack}>
                <Text
                  style={[styles.segmentCount, selected && styles.segmentCountActive]}
                  maxFontSizeMultiplier={1.2}
                >
                  {opt.count}
                </Text>
                <Text
                  style={[styles.segmentLabel, selected && styles.segmentLabelActive]}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                  numberOfLines={1}
                >
                  {opt.label}
                </Text>
              </View>
            ) : (
              <Text
                style={[styles.segmentSingleLabel, selected && styles.segmentLabelActive]}
                maxFontSizeMultiplier={MOTION.maxFontScale}
                numberOfLines={1}
              >
                {opt.label}
              </Text>
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: AUTOMOTIVE.canvas,
  },
  vehicleStage: {
    backgroundColor: '#ECE9E2',
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  plateOuter: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.white,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    padding: 2,
  },
  plateOuterCompact: {
    borderRadius: 6,
    borderWidth: 1.25,
    padding: 1.5,
  },
  plateInner: {
    borderRadius: 4,
    borderWidth: 0.75,
    borderColor: 'rgba(17, 17, 19, 0.25)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    backgroundColor: COLORS.white,
  },
  plateInnerCompact: {
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  plateText: {
    fontFamily: FONTS.extraBold,
    fontSize: 13,
    lineHeight: 17,
    letterSpacing: 0.9,
    fontVariant: ['tabular-nums'],
    color: COLORS.ink,
  },
  plateTextCompact: {
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 0.7,
  },
  dockFrame: {
    ...STAFF_CONTENT,
    marginTop: 'auto',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.sm,
  },
  dockShadow: {
    borderRadius: 22,
    ...SHADOWS.floating,
  },
  dock: {
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#111215',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
  },
  tabBar: {
    flexDirection: 'row',
    position: 'relative',
    padding: 5,
  },
  slidingSlot: {
    position: 'absolute',
    left: 5,
    top: 5,
    bottom: 5,
    justifyContent: 'center',
  },
  slidingPill: {
    flex: 1,
    borderRadius: 17,
    backgroundColor: COLORS.white,
  },
  tabItem: {
    flex: 1,
    minHeight: 54,
    gap: 3,
    paddingVertical: 7,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  tabText: {
    textAlign: 'center',
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 15,
    color: '#A1A1AA',
  },
  tabTextActive: {
    color: COLORS.ink,
    fontFamily: FONTS.bold,
  },
  segmentTrack: {
    flexDirection: 'row',
    position: 'relative',
    backgroundColor: '#EAE7E0',
    borderRadius: RADIUS.lg,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  segmentIndicator: {
    position: 'absolute',
    left: 4,
    top: 4,
    bottom: 4,
    borderRadius: RADIUS.md - 2,
    backgroundColor: COLORS.ink,
  },
  segmentItem: {
    flex: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 6,
    zIndex: 1,
  },
  segmentCountStack: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  segmentCount: {
    fontFamily: FONTS.extraBold,
    fontSize: 16,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
    color: COLORS.ink,
  },
  segmentCountActive: {
    color: COLORS.white,
  },
  segmentLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 15,
    color: COLORS.muted,
    textAlign: 'center',
  },
  segmentSingleLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.muted,
    textAlign: 'center',
  },
  segmentLabelActive: {
    color: COLORS.white,
    fontFamily: FONTS.bold,
  },
});
