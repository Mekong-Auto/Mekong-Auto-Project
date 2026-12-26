// src/components/AiScoreRing.tsx
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useRoleTheme } from '../theme/RoleThemeContext';
import { COLORS, FONTS } from '../theme/tokens';

export interface AiScoreRingProps {
  score?: number | null;
  classification?: 'HOT' | 'WARM' | 'COLD' | null;
  size?: number;
}

/**
 * #9 Visual SVG AI Lead Score Ring for Sales Staff.
 * Instant glanceability of Hot / Warm / Cold lead priority right on each Lead card.
 */
export function AiScoreRing({ score, classification, size = 46 }: AiScoreRingProps) {
  const theme = useRoleTheme();
  const hasScore = typeof score === 'number' && Number.isFinite(score);
  const clamped = hasScore ? Math.max(0, Math.min(100, Math.round(score))) : 0;

  const palette =
    !hasScore
      ? { stroke: theme.border, track: theme.mist2, fill: theme.mist, text: theme.muted }
      : classification === 'HOT'
      ? { stroke: COLORS.error, track: COLORS.errorBg, fill: COLORS.errorSoft, text: COLORS.error }
      : classification === 'WARM'
      ? { stroke: COLORS.warning, track: COLORS.warningBg, fill: COLORS.warningSoft, text: COLORS.warning }
      : { stroke: theme.primary, track: theme.border, fill: theme.soft, text: theme.primaryDark };

  const strokeWidth = 4;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = hasScore ? circumference * (1 - clamped / 100) : circumference;

  return (
    <View
      style={[styles.wrap, { width: size, height: size }]}
      accessible
      accessibilityLabel={hasScore ? `Điểm AI ${clamped} trên 100` : 'Chưa có điểm AI'}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill={palette.fill}
          stroke={palette.track}
          strokeWidth={strokeWidth}
        />
        {hasScore && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={palette.stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={`${circumference}`}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            rotation={-90}
            origin={`${size / 2}, ${size / 2}`}
          />
        )}
      </Svg>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={styles.center}>
          <Text
            style={[styles.scoreText, { color: palette.text }]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.1}
          >
            {hasScore ? clamped : '—'}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreText: {
    fontFamily: FONTS.extraBold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
});
