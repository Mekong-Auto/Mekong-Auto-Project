// src/components/EmptyStateCard.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Ellipse, Line, Path, Rect } from 'react-native-svg';
import { AUTOMOTIVE, COLORS, FONTS, MOTION, RADIUS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { useRoleTheme } from '../theme/RoleThemeContext';
import { MotionPressable } from './MotionPrimitives';

export type EmptyIllustrationKind = 'leads' | 'inventory' | 'workshop' | 'history';

/**
 * Bespoke Peacock (#005F69) & Sea-Glass "N" (#77B2BD) architectural SVG empty-state illustrations.
 * Zero generic AI neon blue, zero navy, zero AI sparkle stars.
 */
function EmptyIllustrationSvg({
  kind,
  compact,
}: {
  kind: EmptyIllustrationKind;
  compact: boolean;
}) {
  const theme = useRoleTheme();
  const width = compact ? 132 : 164;
  const height = compact ? 82 : 102;

  return (
    <View style={compact ? styles.imageCompact : styles.image} accessible={false}>
      <Svg width={width} height={height} viewBox="0 0 164 102">
        {/* Soft tinted ground pool */}
        <Ellipse cx="82" cy="91" rx="60" ry="7.5" fill={theme.mist2} />

        {kind === 'inventory' && (
          <>
            <Circle cx="82" cy="49" r="36" fill={theme.soft} />
            <Circle cx="82" cy="49" r="27" fill="none" stroke={theme.border} strokeWidth="1.2" />
            {/* Optical VIN viewfinder brackets */}
            <Path d="M26 32 V22 H36" fill="none" stroke={theme.accent} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <Path d="M138 32 V22 H128" fill="none" stroke={theme.accent} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <Path d="M26 66 V76 H36" fill="none" stroke={theme.accent} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <Path d="M138 66 V76 H128" fill="none" stroke={theme.accent} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            {/* Minimalist automotive fastback silhouette */}
            <Path
              d="M36 58 L42 50 L62 46 L76 37 H106 L122 46 L130 51 V58 H118 M54 58 H108"
              fill={theme.surface}
              stroke={theme.ink}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Path
              d="M68 46 L78 40 H102 L112 46 Z"
              fill={theme.soft}
              stroke={theme.accent}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <Circle cx="56" cy="59" r="7" fill={theme.ink} />
            <Circle cx="56" cy="59" r="3" fill={theme.surface} />
            <Circle cx="110" cy="59" r="7" fill={theme.ink} />
            <Circle cx="110" cy="59" r="3" fill={theme.surface} />
            <Line x1="32" y1="53" x2="132" y2="53" stroke={theme.interactiveAccent} strokeWidth="1.2" strokeOpacity="0.55" />
          </>
        )}

        {kind === 'workshop' && (
          <>
            <Circle cx="82" cy="48" r="34" fill={theme.soft} />
            {/* Bay dossier frame */}
            <Rect x="29" y="18" width="106" height="62" rx="11" fill={theme.surface} stroke={theme.line} strokeWidth="1.5" />
            <Path d="M29 29 C29 22.9 33.9 18 40 18 H124 C130.1 18 135 22.9 135 29 V32 H29 V29 Z" fill={theme.badgeBg} />
            <Rect x="62" y="23" width="40" height="4" rx="2" fill={theme.accent} />
            {/* Minimalist vehicle contour */}
            <Path
              d="M46 61 L51 54 L67 51 L78 43 H100 L112 51 L118 55 V61 H108 M61 61 H98"
              fill="none"
              stroke={theme.ink}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Path d="M72 51 L80 46 H98 L106 51 Z" fill={theme.soft} stroke={theme.accent} strokeWidth="1.3" strokeLinejoin="round" />
            <Circle cx="62" cy="62" r="5.8" fill={theme.ink} />
            <Circle cx="62" cy="62" r="2.4" fill={theme.surface} />
            <Circle cx="101" cy="62" r="5.8" fill={theme.ink} />
            <Circle cx="101" cy="62" r="2.4" fill={theme.surface} />
            {/* Emerald verified badge */}
            <Circle cx="131" cy="70" r="11" fill={theme.success} />
            <Path d="M126.5 70 L129.6 73.1 L135.8 66.8" fill="none" stroke={theme.isDark ? theme.canvas : '#FFFFFF'} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}

        {kind === 'leads' && (
          <>
            <Circle cx="82" cy="49" r="35" fill={theme.soft} />
            <Rect x="34" y="22" width="94" height="58" rx="12" fill={theme.surface} stroke={theme.line} strokeWidth="1.5" />
            {/* Client avatar monogram */}
            <Circle cx="57" cy="44" r="11" fill={theme.soft} stroke={theme.accent} strokeWidth="1.6" />
            <Circle cx="57" cy="41.5" r="3.4" fill={theme.ink} />
            <Path d="M50.8 50.6 C52.2 47.4 61.8 47.4 63.2 50.6" fill="none" stroke={theme.ink} strokeWidth="1.8" strokeLinecap="round" />
            {/* Editorial contact lines */}
            <Rect x="76" y="37" width="38" height="5" rx="2.5" fill={theme.ink} />
            <Rect x="76" y="46" width="26" height="4" rx="2" fill={theme.border} />
            <Rect x="46" y="63" width="70" height="7" rx="3.5" fill={theme.mist2} />
            <Rect x="50" y="65" width="32" height="3" rx="1.5" fill={theme.accent} />
            {/* Primary add medallion */}
            <Circle cx="126" cy="24" r="10.5" fill={theme.badgeBg} />
            <Path d="M126 19.5 V28.5 M121.5 24 H130.5" stroke={theme.badgeInk} strokeWidth="2.1" strokeLinecap="round" />
          </>
        )}

        {kind === 'history' && (
          <>
            <Circle cx="82" cy="49" r="35" fill={theme.soft} />
            {/* Stacked archive cards */}
            <Rect x="44" y="17" width="76" height="54" rx="10" fill={theme.mist2} stroke={theme.border} strokeWidth="1.2" />
            <Rect x="38" y="24" width="88" height="56" rx="11" fill={theme.surface} stroke={theme.line} strokeWidth="1.5" />
            <Rect x="50" y="36" width="34" height="4.5" rx="2.2" fill={theme.ink} />
            <Rect x="50" y="46" width="52" height="3.5" rx="1.75" fill={theme.border} />
            <Rect x="50" y="55" width="40" height="3.5" rx="1.75" fill={theme.line} />
            <Rect x="50" y="65" width="24" height="5" rx="2.5" fill={theme.soft} stroke={theme.border} strokeWidth="1" />
            {/* Timeline clock medallion */}
            <Circle cx="122" cy="68" r="11" fill={theme.key === 'SERVICE_ADVISOR' ? '#9C6B3B' : theme.primary} />
            <Path d="M122 63 V68.4 L125.6 70.6" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
      </Svg>
    </View>
  );
}

export function EmptyStateCard({
  illustration,
  title,
  description,
  actionLabel,
  actionIcon,
  onAction,
  compact = false,
}: {
  illustration: EmptyIllustrationKind;
  title: string;
  description?: string;
  actionLabel?: string;
  actionIcon?: keyof typeof Ionicons.glyphMap;
  onAction?: () => void;
  compact?: boolean;
}) {
  const theme = useRoleTheme();
  return (
    <View style={[styles.box, { backgroundColor: theme.cardGlass, borderColor: theme.glassBorder }, compact && styles.boxCompact]}>
      <EmptyIllustrationSvg kind={illustration} compact={compact} />
      <Text style={[styles.title, { color: theme.ink }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
        {title}
      </Text>
      {!!description && (
        <Text style={[styles.description, { color: theme.muted }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
          {description}
        </Text>
      )}
      {actionLabel && onAction && (
        <MotionPressable
          haptic="light"
          onPress={onAction}
          accessibilityLabel={actionLabel}
          contentStyle={[styles.actionBtn, { backgroundColor: theme.soft, borderColor: theme.accent }]}
          style={styles.actionWrap}
        >
          {actionIcon && <Ionicons name={actionIcon} size={16} color={theme.primaryDark} accessible={false} />}
          <Text style={[styles.actionText, { color: theme.primaryDark }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
            {actionLabel}
          </Text>
        </MotionPressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xxl,
    paddingHorizontal: SPACING.xl,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.surfaceGlass,
    borderWidth: 1,
    borderColor: COLORS.surfaceGlassBorder,
  },
  boxCompact: {
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.lg,
  },
  image: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  imageCompact: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  title: {
    ...TYPOGRAPHY.h3,
    color: AUTOMOTIVE.midnight,
    textAlign: 'center',
  },
  description: {
    ...TYPOGRAPHY.body,
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: SPACING.xs,
    maxWidth: 300,
  },
  actionWrap: {
    marginTop: SPACING.md,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: MOTION.touchMinSize,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.seaGlassSoft,
    borderWidth: 1.25,
    borderColor: COLORS.seaGlass,
  },
  actionText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.peacockDark,
  },
});
