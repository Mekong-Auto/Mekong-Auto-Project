// src/components/NetworkStatusBanner.tsx
import React, { useSyncExternalStore } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  clearNetworkBanner,
  getNetworkIssueSnapshot,
  subscribeNetworkIssue,
} from '../services/axiosClient';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../theme/tokens';

/**
 * Non-blocking top connectivity banner that surfaces automatically whenever a
 * request fails due to dropped Wi-Fi/4G or server timeout, and auto-dismisses
 * the instant any subsequent API call or WebSocket handshake succeeds.
 */
export function NetworkStatusBanner() {
  const issue = useSyncExternalStore(
    subscribeNetworkIssue,
    getNetworkIssueSnapshot,
    () => null,
  );
  const insets = useSafeAreaInsets();

  if (!issue) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlay, { paddingTop: Math.max(insets.top, 10) + 6 }]}
    >
      <View
        style={[styles.banner, SHADOWS.floating]}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
      >
        <View style={styles.iconWrap}>
          <Ionicons name="cloud-offline-outline" size={18} color={COLORS.white} accessible={false} />
        </View>
        <View style={styles.copy}>
          <Text style={styles.title} numberOfLines={1}>
            Mất kết nối máy chủ Mekong Auto
          </Text>
          <Text style={styles.detail} numberOfLines={2}>
            {issue}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.closeBtn}
          accessibilityRole="button"
          accessibilityLabel="Đóng thông báo mất kết nối"
          onPress={clearNetworkBanner}
        >
          <Ionicons name="close" size={18} color={COLORS.white} accessible={false} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 90,
    paddingHorizontal: SPACING.md,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: '#7F2316',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    paddingLeft: SPACING.md,
    paddingRight: SPACING.xs,
    paddingVertical: SPACING.sm,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.white,
  },
  detail: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 16,
    color: 'rgba(255,255,255,0.9)',
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
