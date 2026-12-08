import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AUTOMOTIVE, COLORS, FONTS, HIT_SLOP, MOTION, RADIUS, SPACING, STAFF_CONTENT } from '../theme/tokens';
import { hapticLight } from '../utils/haptics';

const logoLight = require('../../assets/images/brand/logo-lockup.webp');
const logoDark = require('../../assets/images/brand/logo-lockup-dark.webp');

export function MekongBrand({
  width = 146,
  variant = 'light',
  tintColor,
}: {
  width?: number;
  variant?: 'light' | 'dark';
  tintColor?: string;
}) {
  return (
    <Image
      source={variant === 'dark' ? logoDark : logoLight}
      style={{ width, aspectRatio: 900 / 222, maxWidth: '100%' }}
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
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top }]}>
      <View style={styles.headerInner}>
        <View style={styles.brandWrap}>
          <MekongBrand width={136} variant="dark" />
        </View>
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
          <Ionicons name="log-out-outline" size={16} color={COLORS.white} accessible={false} />
          <Text style={styles.logoutText} maxFontSizeMultiplier={MOTION.maxFontScale}>
            Đăng xuất
          </Text>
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
  children,
}: {
  title: string;
  context: string;
  status?: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <View style={styles.canopy}>
      <View style={styles.contextRow}>
        <Text style={styles.context} maxFontSizeMultiplier={MOTION.maxFontScale}>
          {context}
        </Text>
        {status && (
          <View style={styles.statusPill}>
            <View style={styles.statusDot} />
            <Text style={styles.statusText} maxFontSizeMultiplier={MOTION.maxFontScale}>
              {status}
            </Text>
          </View>
        )}
      </View>
      <View style={styles.titleRow}>
        <Text
          accessibilityRole="header"
          style={styles.title}
          maxFontSizeMultiplier={MOTION.maxFontScale}
        >
          {title}
        </Text>
        {action}
      </View>
      {children && <View style={styles.canopyChildren}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: AUTOMOTIVE.authBackground,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(172, 199, 240, 0.14)',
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
    gap: 6,
    minHeight: 40,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: AUTOMOTIVE.canopyGlass,
    borderWidth: 1,
    borderColor: AUTOMOTIVE.canopyLine,
    borderTopColor: AUTOMOTIVE.canopyRim,
  },
  dimmed: { opacity: 0.62 },
  logoutText: { fontFamily: FONTS.bold, fontSize: 12, color: '#edf5ff' },
  canopy: {
    marginHorizontal: -SPACING.lg,
    marginTop: -SPACING.lg,
    marginBottom: SPACING.lg,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xl,
    backgroundColor: AUTOMOTIVE.midnight,
    backgroundImage: AUTOMOTIVE.canopyGradient,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    borderBottomWidth: 1,
    borderBottomColor: AUTOMOTIVE.canopyLine,
    gap: 6,
  },
  contextRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 10,
    rowGap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  title: {
    flexShrink: 1,
    fontFamily: FONTS.extraBold,
    fontSize: 29,
    lineHeight: 36,
    letterSpacing: -0.85,
    color: COLORS.white,
  },
  context: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    lineHeight: 18,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
    color: AUTOMOTIVE.canopyAccent,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    backgroundColor: AUTOMOTIVE.canopyGlass,
    borderWidth: 1,
    borderColor: AUTOMOTIVE.canopyLine,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#60a5fa',
  },
  statusText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    lineHeight: 16,
    color: '#e2ebfb',
  },
  canopyChildren: {
    marginTop: SPACING.sm,
  },
});
