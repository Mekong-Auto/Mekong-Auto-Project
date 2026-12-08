import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AUTOMOTIVE, COLORS, FONTS, HIT_SLOP, MOTION, RADIUS, SPACING, STAFF_CONTENT } from '../theme/tokens';
import { hapticLight } from '../utils/haptics';

const logo = require('../../assets/images/brand/logo-lockup.webp');

export function MekongBrand({ width = 146, tintColor }: { width?: number; tintColor?: string }) {
  return (
    <Image
      source={logo}
      style={{ width, aspectRatio: 900 / 224, maxWidth: '100%' }}
      contentFit="contain"
      tintColor={tintColor}
      accessibilityLabel="Mekong Auto 3S"
      accessible
    />
  );
}

export function StaffHeader({
  onLogout,
  disabled = false,
}: {
  onLogout: () => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.headerInner}>
        <View style={styles.brandWrap}><MekongBrand width={132} /></View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đăng xuất"
          accessibilityState={{ disabled }}
          disabled={disabled}
          hitSlop={HIT_SLOP}
          onPress={() => {
            hapticLight();
            onLogout();
          }}
          style={({ pressed }) => [styles.logout, (pressed || disabled) && styles.dimmed]}
        >
          <Ionicons name="log-out-outline" size={17} color={COLORS.navy} accessible={false} />
          <Text style={styles.logoutText} maxFontSizeMultiplier={MOTION.maxFontScale}>Đăng xuất</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function StaffOverview({
  title,
  context,
  status,
  action,
}: {
  title: string;
  context: string;
  status?: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.overview}>
      <View style={styles.contextRow}>
        <Text style={styles.context} maxFontSizeMultiplier={MOTION.maxFontScale}>{context}</Text>
        {status && <Text style={styles.statusText} maxFontSizeMultiplier={MOTION.maxFontScale}>{status}</Text>}
      </View>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={styles.title} maxFontSizeMultiplier={MOTION.maxFontScale}>{title}</Text>
        {action}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: AUTOMOTIVE.glass,
    borderBottomWidth: 1,
    borderBottomColor: AUTOMOTIVE.border,
  },
  headerInner: {
    ...STAFF_CONTENT,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.xs,
  },
  brandWrap: { flexShrink: 1 },
  logout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    minHeight: 48,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.pill,
  },
  dimmed: { opacity: 0.62 },
  logoutText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.navy },
  overview: {
    paddingTop: SPACING.xs,
    marginBottom: SPACING.lg,
    gap: SPACING.xs,
  },
  contextRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  title: { flexShrink: 1, fontFamily: FONTS.extraBold, fontSize: 30, lineHeight: 39, letterSpacing: -0.85, color: AUTOMOTIVE.midnight },
  context: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
    lineHeight: 20,
    color: AUTOMOTIVE.steel,
  },
  statusText: {
    fontFamily: FONTS.semibold, fontSize: 12, lineHeight: 18, color: COLORS.brand700,
    borderLeftWidth: 2, borderLeftColor: COLORS.brand200, paddingLeft: SPACING.sm,
  },
});
