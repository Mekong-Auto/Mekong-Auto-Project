// src/components/TodaySummaryBar.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS, MOTION, RADIUS, SPACING } from '../theme/tokens';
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

/**
 * Architectural frosted-glass KPI tones over the Obsidian-to-Platinum Mesh Canopy.
 * Keeps neutral/brand tiles calm monochrome glass and reserves semantic color solely for real status meaning.
 */
const MESH_TONES: Record<SummaryTone, { tint: string; badgeBg: string; activeBorder: string }> = {
  brand: {
    tint: '#FFFFFF',
    badgeBg: 'rgba(255, 255, 255, 0.14)',
    activeBorder: '#FFFFFF',
  },
  success: {
    tint: '#6EE7B7',
    badgeBg: 'rgba(16, 185, 129, 0.22)',
    activeBorder: '#6EE7B7',
  },
  warning: {
    tint: '#FCD34D',
    badgeBg: 'rgba(245, 158, 11, 0.22)',
    activeBorder: '#FCD34D',
  },
  danger: {
    tint: '#FCA5A5',
    badgeBg: 'rgba(239, 68, 68, 0.24)',
    activeBorder: '#FCA5A5',
  },
  neutral: {
    tint: '#E4E4E7',
    badgeBg: 'rgba(255, 255, 255, 0.12)',
    activeBorder: '#FFFFFF',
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
          const tone = MESH_TONES[metric.tone ?? 'neutral'];
          const tileContent = (
            <View
              style={[
                styles.tile,
                metric.active && {
                  backgroundColor: 'rgba(255, 255, 255, 0.24)',
                  borderColor: tone.activeBorder,
                  borderTopColor: tone.activeBorder,
                  borderWidth: 1.5,
                },
              ]}
            >
              <View style={styles.topRow}>
                <View style={[styles.iconBadge, { backgroundColor: tone.badgeBg }]}>
                  <Ionicons name={metric.icon} size={15} color={tone.tint} accessible={false} />
                </View>
                <Text
                  style={styles.value}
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
    marginTop: 4,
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
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: '#F4F4F5',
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
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderTopColor: 'rgba(255, 255, 255, 0.30)',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    minHeight: 72,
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
    fontSize: 21,
    lineHeight: 25,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.4,
    color: COLORS.white,
  },
  label: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 16,
    color: '#FAFAFA',
    marginTop: 6,
  },
  labelActive: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
  },
});
