// src/components/EmptyStateCard.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AUTOMOTIVE, COLORS, FONTS, MOTION, RADIUS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { MotionPressable } from './MotionPrimitives';

const ILLUSTRATIONS = {
  leads: require('../../assets/images/illustrations/empty-leads.webp'),
  inventory: require('../../assets/images/illustrations/empty-inventory.webp'),
  workshop: require('../../assets/images/illustrations/empty-workshop.webp'),
  history: require('../../assets/images/illustrations/empty-history.webp'),
} as const;

export type EmptyIllustrationKind = keyof typeof ILLUSTRATIONS;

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
  return (
    <View style={[styles.box, compact && styles.boxCompact]}>
      <Image
        source={ILLUSTRATIONS[illustration]}
        style={compact ? styles.imageCompact : styles.image}
        contentFit="contain"
        accessible={false}
      />
      <Text style={styles.title} maxFontSizeMultiplier={MOTION.maxFontScale}>
        {title}
      </Text>
      {!!description && (
        <Text style={styles.description} maxFontSizeMultiplier={MOTION.maxFontScale}>
          {description}
        </Text>
      )}
      {actionLabel && onAction && (
        <MotionPressable
          haptic="light"
          onPress={onAction}
          accessibilityLabel={actionLabel}
          contentStyle={styles.actionBtn}
          style={styles.actionWrap}
        >
          {actionIcon && <Ionicons name={actionIcon} size={16} color={COLORS.brand700} accessible={false} />}
          <Text style={styles.actionText} maxFontSizeMultiplier={MOTION.maxFontScale}>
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
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: AUTOMOTIVE.border,
  },
  boxCompact: {
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.lg,
  },
  image: {
    width: 176,
    height: 108,
    marginBottom: SPACING.md,
  },
  imageCompact: {
    width: 140,
    height: 86,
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
    backgroundColor: COLORS.brand50,
    borderWidth: 1,
    borderColor: COLORS.brand200,
  },
  actionText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.brand700,
  },
});
