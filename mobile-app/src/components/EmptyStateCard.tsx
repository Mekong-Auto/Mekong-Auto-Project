// src/components/EmptyStateCard.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MOTION, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { useRoleTheme } from '../theme/RoleThemeContext';
import { StaffButton } from './ui/StaffPrimitives';

export type EmptyIllustrationKind = 'leads' | 'inventory' | 'workshop' | 'history';

export const EMPTY_STATE_ICONS: Record<EmptyIllustrationKind, keyof typeof Ionicons.glyphMap> = {
  leads: 'people-outline',
  inventory: 'car-sport-outline',
  workshop: 'construct-outline',
  history: 'document-text-outline',
};

/**
 * Linear / Vercel-inspired dashed slot empty state with concentric hairline rings,
 * a raised tokenized icon badge, and a unified StaffButton action.
 */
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
    <View
      style={[
        styles.slot,
        { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
        compact && styles.slotCompact,
      ]}
    >
      <View
        accessible={false}
        style={[
          styles.outerRing,
          { borderColor: theme.dividerHairline },
          compact && styles.outerRingCompact,
        ]}
      >
        <View
          style={[
            styles.innerRing,
            { borderColor: theme.dividerAlpha, backgroundColor: theme.soft },
            compact && styles.innerRingCompact,
          ]}
        >
          <View
            style={[
              styles.iconBadge,
              { backgroundColor: theme.surface, borderColor: theme.border },
              compact && styles.iconBadgeCompact,
            ]}
          >
            <Ionicons
              name={EMPTY_STATE_ICONS[illustration]}
              size={compact ? 18 : 20}
              color={theme.primaryDark}
              accessible={false}
            />
          </View>
        </View>
      </View>

      <Text style={[styles.title, { color: theme.ink }]} maxFontSizeMultiplier={MOTION.maxFontScale}>
        {title}
      </Text>

      {!!description && (
        <Text
          style={[styles.description, { color: theme.muted }]}
          maxFontSizeMultiplier={MOTION.maxFontScale}
        >
          {description}
        </Text>
      )}

      {actionLabel && onAction && (
        <StaffButton
          variant="primary"
          size="md"
          label={actionLabel}
          icon={actionIcon}
          onPress={onAction}
          style={compact ? styles.actionWrapCompact : styles.actionWrap}
          contentStyle={styles.actionContent}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
    paddingHorizontal: SPACING.xl,
    borderRadius: RADIUS.card,
    borderWidth: 1.25,
    borderStyle: 'dashed',
  },
  slotCompact: {
    paddingVertical: 18,
    paddingHorizontal: SPACING.lg,
  },
  outerRing: {
    width: 84,
    height: 84,
    borderRadius: RADIUS.round,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.lg,
  },
  outerRingCompact: {
    width: 68,
    height: 68,
    marginBottom: SPACING.md,
  },
  innerRing: {
    width: 64,
    height: 64,
    borderRadius: RADIUS.round,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerRingCompact: {
    width: 52,
    height: 52,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.card,
  },
  iconBadgeCompact: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.sm,
  },
  title: {
    ...TYPOGRAPHY.h3,
    textAlign: 'center',
  },
  description: {
    ...TYPOGRAPHY.body,
    textAlign: 'center',
    marginTop: SPACING.xs,
    maxWidth: 280,
  },
  actionWrap: {
    marginTop: SPACING.lg,
  },
  actionWrapCompact: {
    marginTop: SPACING.md,
  },
  actionContent: {
    paddingHorizontal: 18,
  },
});
