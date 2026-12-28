// src/components/TodaySummaryBar.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { COLORS, FONTS, MOTION, RADIUS, SPACING } from '../theme/tokens';
import { useRoleTheme } from '../theme/RoleThemeContext';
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
 * Asymmetric Editorial Telemetry Strip (Bản A — Trắng Sứ + Sương Xanh Ngọc "N").
 * Soft Sea-Glass telemetry enclosure (#EDF6F8 + #C3DFE5 rim) sitting cleanly on the
 * bright Porcelain Canopy:
 * - Left Anchor: Hero oversized tabular numeral + tracked label + Peacock → Sea-Glass indicator rail.
 * - Right Column: Hairline-divided compact telemetry rows with instant 44pt tap targets.
 */
export function TodaySummaryBar({
  heading,
  metrics,
}: {
  heading?: string;
  metrics: SummaryMetric[];
}) {
  const theme = useRoleTheme();
  if (metrics.length === 0) return null;

  const telemetryDot: Record<SummaryTone, string> = {
    brand: theme.key === 'SERVICE_ADVISOR' && !theme.isDark ? COLORS.accent : theme.interactiveAccent,
    success: theme.success,
    warning: theme.warningBright,
    danger: theme.error,
    neutral: theme.muted,
  };

  const [hero, ...secondary] = metrics;
  const heroTone = hero.tone ?? 'neutral';
  const heroDotColor = telemetryDot[heroTone];
  const heroRailStart = heroTone === 'danger' ? theme.error : heroTone === 'warning' ? theme.warningBright : theme.interactiveAccent;
  const heroRailEnd = heroTone === 'danger' ? theme.error : heroTone === 'warning' ? theme.warning : theme.accent;

  const heroBody = (
    <View style={[styles.heroBlock, hero.active && { backgroundColor: theme.softActive }]}>
      <View style={styles.heroTopMeta}>
        <View style={[styles.toneDot, { backgroundColor: heroDotColor }]} />
        <Text
          style={[
            styles.heroLabel,
            { color: theme.ink3 },
            heroTone === 'danger' && { color: theme.error },
          ]}
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
        >
          {hero.label}
        </Text>
      </View>
      <Text style={[styles.heroValue, { color: theme.ink }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {hero.value}
      </Text>
      <View style={styles.heroIndicatorWrap} accessible={false}>
        <Svg width={36} height={3} viewBox="0 0 36 3">
          <Defs>
            <LinearGradient id={`kpiHeroRail-${theme.key}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor={heroRailStart} />
              <Stop offset="100%" stopColor={heroRailEnd} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="36" height="3" rx="1.5" fill={`url(#kpiHeroRail-${theme.key})`} />
        </Svg>
      </View>
    </View>
  );

  return (
    <View style={styles.wrap} accessibilityRole="summary">
      {!!heading && (
        <Text style={[styles.heading, { color: theme.muted }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
          {heading}
        </Text>
      )}

      <View
        style={[
          styles.telemetryCard,
          { backgroundColor: theme.glassSoft, borderColor: theme.glassBorder },
        ]}
      >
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
              <View style={[styles.verticalDivider, { backgroundColor: theme.dividerAlpha }]} />
              <View style={styles.secondaryCol}>
                {secondary.map((metric, idx) => {
                  const dotColor = telemetryDot[metric.tone ?? 'neutral'];
                  const rowContent = (
                    <View
                      style={[
                        styles.secondaryRow,
                        idx > 0 && [styles.secondaryRowDivider, { borderTopColor: theme.dividerHairline }],
                        metric.active && { backgroundColor: theme.softActive },
                      ]}
                    >
                      <View style={styles.secondaryLeft}>
                        <View style={[styles.toneDot, { backgroundColor: dotColor }]} />
                        <Text
                          style={[
                            styles.secondaryLabel,
                            { color: theme.ink3 },
                            metric.active && [styles.secondaryLabelActive, { color: theme.interactiveAccent }],
                          ]}
                          numberOfLines={1}
                          maxFontSizeMultiplier={1.2}
                        >
                          {metric.label}
                        </Text>
                      </View>
                      <View style={styles.secondaryRight}>
                        <Text
                          style={[styles.secondaryValue, { color: theme.ink }]}
                          numberOfLines={1}
                          maxFontSizeMultiplier={1.2}
                        >
                          {metric.value}
                        </Text>
                        {metric.onPress && (
                          <Ionicons
                            name="chevron-forward"
                            size={13}
                            color={metric.active ? theme.interactiveAccent : theme.muted}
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
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 2,
  },
  heading: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: COLORS.muted,
    marginBottom: SPACING.xs + 2,
  },
  telemetryCard: {
    backgroundColor: COLORS.surfaceGlassSoft,
    borderWidth: 1,
    borderColor: COLORS.surfaceGlassBorder,
    borderRadius: RADIUS.lg,
    padding: SPACING.sm,
    boxShadow: '0 4px 16px rgba(11, 42, 47, 0.05)',
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: SPACING.sm + 2,
  },
  heroFlex: {
    flex: 1.0,
    minWidth: 0,
  },
  heroBlock: {
    flex: 1,
    minHeight: 84,
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: RADIUS.md,
  },
  heroBlockActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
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
    color: COLORS.ink3,
    flexShrink: 1,
  },
  heroValue: {
    fontFamily: FONTS.extraBold,
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
    color: COLORS.ink,
    marginTop: 4,
  },
  heroIndicatorWrap: {
    marginTop: 6,
  },
  verticalDivider: {
    width: 1,
    backgroundColor: 'rgba(0, 95, 105, 0.14)',
    marginVertical: 4,
  },
  secondaryCol: {
    flex: 1.3,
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
    borderTopColor: 'rgba(0, 95, 105, 0.10)',
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
  },
  secondaryRowActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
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
    color: COLORS.ink3,
    flexShrink: 1,
  },
  secondaryLabelActive: {
    fontFamily: FONTS.bold,
    color: COLORS.peacock,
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
    color: COLORS.ink,
  },
  toneDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    flexShrink: 0,
  },
});
