// src/components/ui/StaffPrimitives.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { FONTS, HIT_SLOP, MOTION, RADIUS, SPACING } from '../../theme/tokens';
import { useRoleTheme, useThemedColors } from '../../theme/RoleThemeContext';
import { hapticSelection } from '../../utils/haptics';
import { MotionPressable } from '../MotionPrimitives';

type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];

/**
 * Single source of truth for Operate-mode UI primitive geometry across all 3 staff roles.
 * Every interactive button guarantees >= 44px touch height (WCAG / Apple HIG).
 */
export const STAFF_PRIMITIVE_METRICS = {
  buttonHeight: {
    lg: 48,
    md: 44,
    sm: 44,
  },
  buttonRadius: {
    lg: 12,
    md: RADIUS.sm,
    sm: RADIUS.sm,
  },
  buttonFontSize: {
    lg: 14.5,
    md: 13,
    sm: 12.5,
  },
  chipHeight: 40,
  chipRadius: RADIUS.xs,
  noticeRadius: RADIUS.sm,
  dotSize: 6,
} as const;

export type StaffButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
export type StaffButtonSize = 'lg' | 'md' | 'sm';

export interface StaffButtonProps {
  label: string;
  onPress: () => void;
  variant?: StaffButtonVariant;
  size?: StaffButtonSize;
  icon?: IoniconsName;
  trailingIcon?: IoniconsName;
  loading?: boolean;
  loadingLabel?: string;
  disabled?: boolean;
  haptic?: 'light' | 'medium' | 'none';
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  numberOfLines?: number;
}

export function StaffButton({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
  trailingIcon,
  loading = false,
  loadingLabel,
  disabled = false,
  haptic,
  style,
  contentStyle,
  accessibilityLabel,
  numberOfLines = 1,
}: StaffButtonProps) {
  const theme = useRoleTheme();
  const COLORS = useThemedColors();

  const isDisabled = Boolean(disabled || loading);
  const resolvedHaptic =
    haptic ?? (variant === 'primary' || variant === 'danger' ? 'medium' : 'light');

  const minHeight = STAFF_PRIMITIVE_METRICS.buttonHeight[size];
  const borderRadius = STAFF_PRIMITIVE_METRICS.buttonRadius[size];
  const fontSize = STAFF_PRIMITIVE_METRICS.buttonFontSize[size];
  const iconSize = size === 'lg' ? 16 : 15;
  const paddingHorizontal = size === 'lg' ? SPACING.lg : size === 'md' ? SPACING.md : 11;

  let backgroundColor: string;
  let textColor: string;
  let borderColor = 'transparent';
  let borderWidth = 0;

  switch (variant) {
    case 'primary':
      backgroundColor = theme.primary;
      textColor = COLORS.white;
      break;
    case 'secondary':
      backgroundColor = theme.soft;
      textColor = theme.primaryDark;
      break;
    case 'outline':
      backgroundColor = theme.surfaceSubtle;
      textColor = theme.ink3;
      borderColor = theme.line;
      borderWidth = 1;
      break;
    case 'danger':
      backgroundColor = COLORS.errorSoft;
      textColor = COLORS.error;
      break;
    case 'ghost':
      backgroundColor = 'transparent';
      textColor = theme.primaryDark;
      break;
  }

  return (
    <MotionPressable
      haptic={resolvedHaptic}
      style={style}
      contentStyle={[
        styles.buttonBase,
        {
          minHeight,
          borderRadius,
          paddingHorizontal,
          backgroundColor,
          borderColor,
          borderWidth,
        },
        isDisabled && styles.disabled,
        contentStyle,
      ]}
      disabled={isDisabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
    >
      {loading ? (
        <>
          <ActivityIndicator size="small" color={textColor} />
          {!!loadingLabel && (
            <Text
              style={[styles.buttonText, { color: textColor, fontSize }]}
              numberOfLines={numberOfLines}
              maxFontSizeMultiplier={MOTION.maxFontScale}
            >
              {loadingLabel}
            </Text>
          )}
        </>
      ) : (
        <>
          {icon && <Ionicons name={icon} size={iconSize} color={textColor} accessible={false} />}
          <Text
            style={[styles.buttonText, { color: textColor, fontSize }]}
            numberOfLines={numberOfLines}
            maxFontSizeMultiplier={MOTION.maxFontScale}
          >
            {label}
          </Text>
          {trailingIcon && (
            <Ionicons name={trailingIcon} size={iconSize} color={textColor} accessible={false} />
          )}
        </>
      )}
    </MotionPressable>
  );
}

export type FilterChipTone = 'brand' | 'solid' | 'danger' | 'warning' | 'success';

export interface FilterChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  tone?: FilterChipTone;
  icon?: IoniconsName;
  toggleIcon?: boolean;
  flex?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function FilterChip({
  label,
  selected,
  onPress,
  tone = 'brand',
  icon,
  toggleIcon = false,
  flex = false,
  disabled = false,
  style,
  accessibilityLabel,
}: FilterChipProps) {
  const theme = useRoleTheme();
  const COLORS = useThemedColors();

  let bg = theme.mist2;
  let borderColor = 'transparent';
  let textColor = theme.ink3;

  if (selected) {
    switch (tone) {
      case 'solid':
        bg = theme.primary;
        borderColor = theme.primary;
        textColor = COLORS.white;
        break;
      case 'danger':
        bg = COLORS.errorSoft;
        borderColor = COLORS.error;
        textColor = COLORS.error;
        break;
      case 'warning':
        bg = COLORS.warningSoft;
        borderColor = COLORS.warningBright;
        textColor = COLORS.warning;
        break;
      case 'success':
        bg = COLORS.successSoft;
        borderColor = COLORS.success;
        textColor = COLORS.successStrong;
        break;
      default:
        bg = theme.soft;
        borderColor = theme.accent;
        textColor = theme.primaryDark;
        break;
    }
  }

  const resolvedIcon: IoniconsName | undefined = toggleIcon
    ? selected
      ? 'checkmark'
      : 'add'
    : icon;

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      activeOpacity={0.78}
      hitSlop={HIT_SLOP}
      onPress={() => {
        hapticSelection();
        onPress();
      }}
      style={[
        styles.chipBase,
        flex && styles.chipFlex,
        { backgroundColor: bg, borderColor },
        disabled && styles.disabled,
        style,
      ]}
    >
      {resolvedIcon && (
        <Ionicons
          name={resolvedIcon}
          size={13}
          color={textColor}
          accessible={false}
        />
      )}
      <Text
        style={[
          styles.chipText,
          { color: textColor },
          selected && styles.chipTextSelected,
        ]}
        numberOfLines={1}
        maxFontSizeMultiplier={MOTION.maxFontScale}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export type StatusDotTone = 'brand' | 'success' | 'warning' | 'danger' | 'muted';

export interface StatusDotLabelProps {
  label: string;
  tone?: StatusDotTone;
  color?: string;
  dotColor?: string;
  showDot?: boolean;
  showChevron?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function StatusDotLabel({
  label,
  tone = 'brand',
  color,
  dotColor,
  showDot = true,
  showChevron = false,
  style,
}: StatusDotLabelProps) {
  const theme = useRoleTheme();
  const COLORS = useThemedColors();

  let resolvedTextColor = color;
  let resolvedDotColor = dotColor ?? color;

  if (!resolvedTextColor) {
    switch (tone) {
      case 'success':
        resolvedTextColor = COLORS.successStrong;
        resolvedDotColor = resolvedDotColor ?? COLORS.success;
        break;
      case 'warning':
        resolvedTextColor = COLORS.warning;
        resolvedDotColor = resolvedDotColor ?? COLORS.warningBright;
        break;
      case 'danger':
        resolvedTextColor = COLORS.error;
        resolvedDotColor = resolvedDotColor ?? COLORS.error;
        break;
      case 'muted':
        resolvedTextColor = theme.muted;
        resolvedDotColor = resolvedDotColor ?? theme.muted;
        break;
      default:
        resolvedTextColor = theme.primaryDark;
        resolvedDotColor = resolvedDotColor ?? theme.interactiveAccent;
        break;
    }
  }

  return (
    <View style={[styles.statusInline, style]}>
      {showDot && (
        <View style={[styles.statusDot, { backgroundColor: resolvedDotColor ?? resolvedTextColor }]} />
      )}
      <Text
        style={[styles.statusInlineText, { color: resolvedTextColor }]}
        numberOfLines={1}
        maxFontSizeMultiplier={MOTION.maxFontScale}
      >
        {label}
      </Text>
      {showChevron && (
        <Ionicons name="chevron-forward" size={14} color={theme.muted} accessible={false} />
      )}
    </View>
  );
}

export type InlineNoticeTone = 'info' | 'warning' | 'error' | 'success';

export interface InlineNoticeProps {
  tone: InlineNoticeTone;
  message: string;
  icon?: IoniconsName;
  actionLabel?: string;
  onAction?: () => void;
  actionTone?: 'primary' | 'danger' | 'inherit';
  actionDisabled?: boolean;
  actionAccessibilityLabel?: string;
  role?: 'alert' | 'none';
  numberOfLines?: number;
  style?: StyleProp<ViewStyle>;
}

export function InlineNotice({
  tone,
  message,
  icon,
  actionLabel,
  onAction,
  actionTone = 'inherit',
  actionDisabled = false,
  actionAccessibilityLabel,
  role = 'none',
  numberOfLines,
  style,
}: InlineNoticeProps) {
  const theme = useRoleTheme();
  const COLORS = useThemedColors();

  let bg: string;
  let textColor: string;
  let defaultIcon: IoniconsName;

  switch (tone) {
    case 'warning':
      bg = COLORS.warningSoft;
      textColor = COLORS.warning;
      defaultIcon = 'warning-outline';
      break;
    case 'error':
      bg = COLORS.errorSoft;
      textColor = COLORS.error;
      defaultIcon = 'alert-circle-outline';
      break;
    case 'success':
      bg = COLORS.successSoft;
      textColor = COLORS.successStrong;
      defaultIcon = 'checkmark-circle-outline';
      break;
    default:
      bg = theme.soft;
      textColor = theme.ink;
      defaultIcon = 'information-circle-outline';
      break;
  }

  const iconColor = tone === 'info' ? theme.primaryDark : textColor;
  const resolvedActionColor =
    actionTone === 'danger'
      ? COLORS.error
      : actionTone === 'primary'
      ? theme.primaryDark
      : iconColor;

  return (
    <View
      style={[styles.noticeBase, { backgroundColor: bg }, style]}
      accessibilityRole={role === 'alert' ? 'alert' : undefined}
      accessibilityLiveRegion="polite"
    >
      <Ionicons
        name={icon ?? defaultIcon}
        size={16}
        color={iconColor}
        style={styles.noticeIcon}
        accessible={false}
      />
      <Text
        style={[styles.noticeText, { color: textColor }]}
        numberOfLines={numberOfLines}
        maxFontSizeMultiplier={MOTION.maxFontScale}
      >
        {message}
      </Text>
      {!!actionLabel && onAction && (
        <TouchableOpacity
          style={styles.noticeActionBtn}
          disabled={actionDisabled}
          accessibilityRole="button"
          accessibilityLabel={actionAccessibilityLabel ?? actionLabel}
          onPress={() => {
            hapticSelection();
            onAction();
          }}
        >
          <Text
            style={[
              styles.noticeActionText,
              { color: resolvedActionColor },
              actionDisabled && styles.disabled,
            ]}
            maxFontSizeMultiplier={MOTION.maxFontScale}
          >
            {actionLabel}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  buttonBase: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  buttonText: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: FONTS.bold,
  },
  disabled: {
    opacity: 0.48,
  },
  chipBase: {
    minHeight: STAFF_PRIMITIVE_METRICS.chipHeight,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: STAFF_PRIMITIVE_METRICS.chipRadius,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  chipFlex: {
    flex: 1,
    paddingHorizontal: 6,
  },
  chipText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    textAlign: 'center',
  },
  chipTextSelected: {
    fontFamily: FONTS.bold,
  },
  statusInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  statusDot: {
    width: STAFF_PRIMITIVE_METRICS.dotSize,
    height: STAFF_PRIMITIVE_METRICS.dotSize,
    borderRadius: STAFF_PRIMITIVE_METRICS.dotSize / 2,
  },
  statusInlineText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  noticeBase: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: STAFF_PRIMITIVE_METRICS.noticeRadius,
  },
  noticeIcon: {
    flexShrink: 0,
  },
  noticeText: {
    flex: 1,
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
    lineHeight: 18,
  },
  noticeActionBtn: {
    minHeight: MOTION.touchMinSize,
    paddingHorizontal: SPACING.xs,
    marginVertical: -10,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  noticeActionText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
});
