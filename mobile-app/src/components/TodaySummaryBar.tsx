// src/components/TodaySummaryBar.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AUTOMOTIVE, COLORS, FONTS, MOTION, RADIUS, SHADOWS, SPACING } from '../theme/tokens';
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

const TONE_MAP: Record<SummaryTone, { tint: string; soft: string; border: string }> = {
  brand: { tint: COLORS.brand600, soft: COLORS.brand50, border: COLORS.brand200 },
  success: { tint: COLORS.success, soft: COLORS.successSoft, border: COLORS.successBg },
  warning: { tint: COLORS.warning, soft: COLORS.warningSoft, border: COLORS.warningBg },
  danger: { tint: COLORS.error, soft: COLORS.errorSoft, border: COLORS.errorBg },
  neutral: { tint: AUTOMOTIVE.steel, soft: COLORS.mist, border: AUTOMOTIVE.border },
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
          const tone = TONE_MAP[metric.tone ?? 'neutral'];
          const tileContent = (
            <View
              style={[
                styles.tile,
                SHADOWS.card,
                metric.active && { borderColor: tone.tint, backgroundColor: tone.soft },
              ]}
            >
              <View style={styles.topRow}>
                <View style={[styles.iconBadge, { backgroundColor: tone.soft }]}>
                  <Ionicons name={metric.icon} size={15} color={tone.tint} accessible={false} />
                </View>
                <Text
                  style={[styles.value, { color: metric.active ? tone.tint : AUTOMOTIVE.midnight }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.25}
                >
                  {metric.value}
                </Text>
              </View>
              <Text
                style={styles.label}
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
    marginBottom: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.xs + 2,
  },
  heading: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: AUTOMOTIVE.steel,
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
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: AUTOMOTIVE.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    minHeight: 68,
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
  },
  label: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.muted,
    marginTop: 6,
  },
});
