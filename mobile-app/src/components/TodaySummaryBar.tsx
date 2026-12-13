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

const TELEMETRY_DOT: Record<SummaryTone, string> = {
  brand: '#D4B083',
  success: '#52B788',
  warning: '#E9C46A',
  danger: '#E07A5F',
  neutral: '#A1A1AA',
};

/**
 * Asymmetric Editorial Telemetry Strip (Porsche / Polestar Cockpit).
 * Eliminates the generic AI "3 equal glass boxes" pattern:
 * - Left Anchor: Hero oversized tabular numeral + tracked label + subtle active accent rail.
 * - Right Column: Hairline-divided compact telemetry rows with instant 44pt tap targets.
 */
export function TodaySummaryBar({
  heading = 'Tổng quan ca làm việc',
  metrics,
}: {
  heading?: string;
  metrics: SummaryMetric[];
}) {
  if (metrics.length === 0) return null;

  const [hero, ...secondary] = metrics;
  const heroDotColor = TELEMETRY_DOT[hero.tone ?? 'neutral'];

  const heroBody = (
    <View style={[styles.heroBlock, hero.active && styles.heroBlockActive]}>
      <View style={styles.heroTopMeta}>
        <View style={[styles.toneDot, { backgroundColor: heroDotColor }]} />
        <Text style={styles.heroLabel} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {hero.label}
        </Text>
      </View>
      <Text style={styles.heroValue} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {hero.value}
      </Text>
      <View
        style={[
          styles.heroIndicatorLine,
          hero.active && { backgroundColor: heroDotColor, opacity: 1 },
        ]}
      />
    </View>
  );

  return (
    <View style={styles.wrap} accessibilityRole="summary">
      <View style={styles.topRule} />
      <Text style={styles.heading} maxFontSizeMultiplier={MOTION.maxFontScale}>
        {heading}
      </Text>

      <View style={styles.splitRow}>
        {/* Left Asymmetric Hero Anchor */}
        {hero.onPress ? (
          <MotionPressable
            haptic="selection"
            onPress={hero.onPress}
            accessibilityRole="button"
            accessibilityLabel={`${hero.label}: ${hero.value}`}
            accessibilityState={{ selected: Boolean(hero.active) }}
            style={styles.heroFlex}
          >
            {heroBody}
          </MotionPressable>
        ) : (
          <View
            style={styles.heroFlex}
            accessible
            accessibilityLabel={`${hero.label}: ${hero.value}`}
          >
            {heroBody}
          </View>
        )}

        {/* Vertical Architectural Divider + Secondary Telemetry Stack */}
        {secondary.length > 0 && (
          <>
            <View style={styles.verticalDivider} />
            <View style={styles.secondaryCol}>
              {secondary.map((metric, idx) => {
                const dotColor = TELEMETRY_DOT[metric.tone ?? 'neutral'];
                const rowContent = (
                  <View
                    style={[
                      styles.secondaryRow,
                      idx > 0 && styles.secondaryRowDivider,
                      metric.active && styles.secondaryRowActive,
                    ]}
                  >
                    <View style={styles.secondaryLeft}>
                      <View style={[styles.toneDot, { backgroundColor: dotColor }]} />
                      <Text
                        style={[styles.secondaryLabel, metric.active && styles.secondaryLabelActive]}
                        numberOfLines={1}
                        maxFontSizeMultiplier={1.2}
                      >
                        {metric.label}
                      </Text>
                    </View>
                    <View style={styles.secondaryRight}>
                      <Text
                        style={styles.secondaryValue}
                        numberOfLines={1}
                        maxFontSizeMultiplier={1.2}
                      >
                        {metric.value}
                      </Text>
                      {metric.onPress && (
                        <Ionicons
                          name="chevron-forward"
                          size={13}
                          color={metric.active ? COLORS.white : '#71717A'}
                          accessible={false}
                        />
                      )}
                    </View>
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
                    >
                      {rowContent}
                    </MotionPressable>
                  );
                }

                return (
                  <View
                    key={metric.id}
                    accessible
                    accessibilityLabel={`${metric.label}: ${metric.value}`}
                  >
                    {rowContent}
                  </View>
                );
              })}
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 2,
  },
  topRule: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    marginBottom: SPACING.sm + 2,
  },
  heading: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1.0,
    textTransform: 'uppercase',
    color: '#71717A',
    marginBottom: SPACING.sm,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: SPACING.md,
  },
  heroFlex: {
    flex: 1.02,
    minWidth: 0,
  },
  heroBlock: {
    flex: 1,
    minHeight: 88,
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: RADIUS.md,
  },
  heroBlockActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  heroTopMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 16,
    color: '#D4D4D8',
    flexShrink: 1,
  },
  heroValue: {
    fontFamily: FONTS.extraBold,
    fontSize: 38,
    lineHeight: 42,
    letterSpacing: -1.6,
    fontVariant: ['tabular-nums'],
    color: COLORS.white,
    marginTop: 4,
  },
  heroIndicatorLine: {
    height: 2,
    width: 28,
    borderRadius: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    marginTop: 6,
  },
  verticalDivider: {
    width: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.11)',
    marginVertical: 4,
  },
  secondaryCol: {
    flex: 1.28,
    minWidth: 0,
    justifyContent: 'center',
  },
  secondaryRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  secondaryRowDivider: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
  },
  secondaryRowActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
  },
  secondaryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
    minWidth: 0,
  },
  secondaryLabel: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 16,
    color: '#A1A1AA',
    flexShrink: 1,
  },
  secondaryLabelActive: {
    fontFamily: FONTS.bold,
    color: COLORS.white,
  },
  secondaryRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  secondaryValue: {
    fontFamily: FONTS.extraBold,
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'],
    color: COLORS.white,
  },
  toneDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    flexShrink: 0,
  },
});
