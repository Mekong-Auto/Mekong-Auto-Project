// src/components/TodaySummaryBar.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AUTOMOTIVE, COLORS, FONTS, MOTION, RADIUS, SPACING } from '../theme/tokens';
import { MotionPressable } from './MotionPrimitives';

export type SummaryTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';

export interface SummaryMetric {
  id: string;
  label: string;
  value: string | number;
  icon: keyof typeof Ionicons.glyphMap;
  tone?: SummaryTone;
  active?: boolean;
  onPress?: () => void;
}

const CANOPY_TONES: Record<SummaryTone, { tint: string; badgeBg: string; activeBorder: string }> = {
  brand: {
    tint: '#93c5fd',
    badgeBg: 'rgba(59, 130, 246, 0.22)',
    activeBorder: '#7cb3ff',
  },
  success: {
    tint: '#6ee7b7',
    badgeBg: 'rgba(16, 185, 129, 0.22)',
    activeBorder: '#34d399',
  },
  warning: {
    tint: '#fcd34d',
    badgeBg: 'rgba(245, 158, 11, 0.24)',
    activeBorder: '#fbbf24',
  },
  danger: {
    tint: '#fca5a5',
    badgeBg: 'rgba(239, 68, 68, 0.25)',
    activeBorder: '#f87171',
  },
  neutral: {
    tint: '#cbd5e1',
    badgeBg: 'rgba(148, 163, 184, 0.2)',
    activeBorder: '#93c5fd',
  },
};

export function TodaySummaryBar({
  heading = 'Tổng quan ca làm việc',
  metrics,
}: {
  heading?: string;
  metrics: SummaryMetric[];
}) {
  return (
    <View style={styles.wrap} accessibilityRole="summary">
      <View style={styles.headerRow}>
        <Text style={styles.heading} maxFontSizeMultiplier={MOTION.maxFontScale}>
          {heading}
        </Text>
      </View>
      <View style={styles.grid}>
        {metrics.map((metric) => {
          const tone = CANOPY_TONES[metric.tone ?? 'neutral'];
          const tileContent = (
            <View
              style={[
                styles.tile,
                metric.active && {
                  backgroundColor: AUTOMOTIVE.canopyGlassActive,
                  borderColor: tone.activeBorder,
                  borderTopColor: tone.activeBorder,
                },
              ]}
            >
              <View style={styles.topRow}>
                <View style={[styles.iconBadge, { backgroundColor: tone.badgeBg }]}>
                  <Ionicons name={metric.icon} size={15} color={tone.tint} accessible={false} />
                </View>
                <Text
                  style={[styles.value, metric.active && { color: COLORS.white }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.25}
                >
                  {metric.value}
                </Text>
              </View>
              <Text
                style={[styles.label, metric.active && styles.labelActive]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
              >
                {metric.label}
              </Text>
            </View>
          );

          if (metric.onPress) {
            return (
              <MotionPressable
                key={metric.id}
                haptic="selection"
                onPress={metric.onPress}
                accessibilityRole="button"
                accessibilityLabel={`${metric.label}: ${metric.value}`}
                accessibilityState={{ selected: Boolean(metric.active) }}
                style={styles.tileFlex}
              >
                {tileContent}
              </MotionPressable>
            );
          }

          return (
            <View
              key={metric.id}
              style={styles.tileFlex}
              accessible
              accessibilityLabel={`${metric.label}: ${metric.value}`}
            >
              {tileContent}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  heading: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: AUTOMOTIVE.canopyMuted,
  },
  grid: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  tileFlex: {
    flex: 1,
    minWidth: 0,
  },
  tile: {
    backgroundColor: AUTOMOTIVE.canopyGlass,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: AUTOMOTIVE.canopyLine,
    borderTopColor: AUTOMOTIVE.canopyRim,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    minHeight: 70,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  iconBadge: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    fontFamily: FONTS.extraBold,
    fontSize: 20,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.4,
    color: COLORS.white,
  },
  label: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 16,
    color: AUTOMOTIVE.canopyMuted,
    marginTop: 6,
  },
  labelActive: {
    color: COLORS.white,
  },
});
