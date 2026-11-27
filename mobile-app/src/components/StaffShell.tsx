import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS, RADIUS, SPACING, STAFF_CONTENT } from '../theme/tokens';

const logo = require('../../assets/images/brand/logo-lockup.webp');

export function MekongBrand({ width = 146 }: { width?: number }) {
  return (
    <Image
      source={logo}
      style={{ width, aspectRatio: 900 / 224, maxWidth: '100%' }}
      contentFit="contain"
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
          onPress={onLogout}
          style={({ pressed }) => [styles.logout, (pressed || disabled) && styles.dimmed]}
        >
          <Ionicons name="log-out-outline" size={17} color={COLORS.navy} />
          <Text style={styles.logoutText}>Đăng xuất</Text>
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
        <Text style={styles.context}>{context}</Text>
        {status && <Text style={styles.statusText}>{status}</Text>}
      </View>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        {action}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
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
    borderRadius: RADIUS.sm,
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
  title: { flexShrink: 1, fontFamily: FONTS.bold, fontSize: 29, lineHeight: 38, letterSpacing: -0.7, color: COLORS.navy },
  context: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
    lineHeight: 20,
    color: COLORS.muted,
  },
  statusText: {
    fontFamily: FONTS.semibold, fontSize: 12, lineHeight: 18, color: COLORS.brand700,
    borderLeftWidth: 2, borderLeftColor: COLORS.brand200, paddingLeft: SPACING.sm,
  },
});
