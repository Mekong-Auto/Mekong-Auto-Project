import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import type { ComponentProps } from 'react';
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
        <View style={styles.brandWrap}><MekongBrand /></View>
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
  icon,
}: {
  title: string;
  context: string;
  status?: string;
  icon: ComponentProps<typeof Ionicons>['name'];
}) {
  return (
    <View style={styles.overview}>
      <View style={styles.overviewCopy}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        <Text style={styles.context}>{context}</Text>
        {status && (
          <View style={styles.status}>
            <View style={styles.statusDot} />
            <Text style={styles.statusText}>{status}</Text>
          </View>
        )}
      </View>
      <View style={styles.roleIcon} accessible={false} importantForAccessibility="no">
        <Ionicons name={icon} color={COLORS.brand200} size={24} />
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
    paddingVertical: SPACING.sm,
  },
  brandWrap: { flexShrink: 1 },
  logout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.surfaceSubtle,
  },
  dimmed: { opacity: 0.62 },
  logoutText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.navy },
  overview: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: SPACING.md,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.navy,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
  },
  overviewCopy: { flex: 1, minWidth: 0 },
  title: { fontFamily: FONTS.extraBold, fontSize: 23, lineHeight: 30, color: COLORS.white },
  context: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.navyMuted,
    marginTop: SPACING.xs,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: SPACING.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.navyLine,
    borderRadius: RADIUS.pill,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.brand300 },
  statusText: { flexShrink: 1, fontFamily: FONTS.bold, fontSize: 11, color: COLORS.navyMuted },
  roleIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.navyLine,
    borderRadius: RADIUS.md,
  },
});
