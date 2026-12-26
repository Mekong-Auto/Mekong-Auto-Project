// src/components/StaffSecuritySettingsModal.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import {
  clearAllAdvisorIntakeDrafts,
  countAdvisorIntakeDrafts,
} from '../services/advisorIntakeDraft';
import { identitySession, type MobileStaffRole } from '../services/axiosClient';
import {
  biometricAuth,
  roleDisplayNameVi,
  type BiometricCapability,
  type BiometricEnrollment,
} from '../services/biometricAuth';
import { themeModeLabelVi } from '../services/staffPreferences';
import { useRoleTheme, useStaffPreferences } from '../theme/RoleThemeContext';
import { COLORS, FONTS, HIT_SLOP, MOTION, RADIUS, SHADOWS, SPACING } from '../theme/tokens';
import { hapticError, hapticSelection, hapticSuccess } from '../utils/haptics';
import { playSwitchTick } from '../utils/moodSounds';
import { copyOrShareStaffText, dialCustomerPhone, staffInitials } from '../utils/staffQuickActions';
import { useToast } from './LiquidToast';
import { MoodThemeSwitch } from './MoodThemeSwitch';
import { useThemeDepthTransition } from './ThemeTransitionStage';

export interface StaffSecuritySettingsModalProps {
  visible: boolean;
  role: MobileStaffRole;
  identityMode: boolean;
  onClose: () => void;
  onQuickLock: () => void;
  onSignOut: () => void | Promise<void>;
  onStatusChange?: (enrolled: boolean) => void;
}

type FeedbackNotice = {
  tone: 'success' | 'info' | 'error';
  text: string;
};

const WORKSHOP_SUPPORT_PHONE = '19001800';

function BentoToggleSwitch({
  value,
  disabled = false,
  loading = false,
  onColor,
  offColor,
  borderColor,
  accessibilityLabel,
  onToggle,
}: {
  value: boolean;
  disabled?: boolean;
  loading?: boolean;
  onColor: string;
  offColor: string;
  borderColor: string;
  accessibilityLabel: string;
  onToggle: () => void;
}) {
  const knobX = useSharedValue(value ? 18 : 0);

  useEffect(() => {
    knobX.set(
      withTiming(value ? 18 : 0, {
        duration: 210,
        easing: Easing.bezier(0.32, 1.18, 0.36, 1),
      }),
    );
  }, [knobX, value]);

  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: knobX.get() }],
  }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      hitSlop={HIT_SLOP}
      onPress={onToggle}
      style={[
        styles.bentoSwitch,
        {
          backgroundColor: value ? onColor : offColor,
          borderColor: value ? onColor : borderColor,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      {loading ? (
        <View style={styles.switchLoader}>
          <ActivityIndicator size="small" color={COLORS.white} />
        </View>
      ) : (
        <Animated.View style={[styles.bentoSwitchKnob, knobStyle]} />
      )}
    </Pressable>
  );
}

/**
 * Staff Settings Hub — Approved Layout B (Bento Command Deck) with Idea 1 Slate Peacock Dark + Dusk Tokens:
 *  - Compact muted Staff Badge (zero bright cyan slab in dark mode)
 *  - Thumb-reach 3-Stop Celestial Theme Toggle (Sáng · Chiều dịu · Tối) + 3 distinct sounds
 *  - 2×2 Bento Quick Tiles: real Switches for Biometric & Haptic/Sound + consistent › chevrons for Text Size & Device Mode
 *  - Drafts & IT Diagnostics drill-in row (›)
 *  - Quick Lock (when enrolled) + Call Manager + dedicated dark destructive Sign Out (#FF9C8C / #3A201E)
 */
export function StaffSecuritySettingsModal({
  visible,
  role,
  identityMode,
  onClose,
  onQuickLock,
  onSignOut,
  onStatusChange,
}: StaffSecuritySettingsModalProps) {
  const theme = useRoleTheme();
  const {
    preferences,
    setThemeMode,
    setHapticAndSoundEnabled,
    setTextScaleMode,
    setDeviceMode,
  } = useStaffPreferences();
  const { showToast } = useToast();
  const { width } = useWindowDimensions();
  const { stageAnimStyle, ringAnimStyle } = useThemeDepthTransition();

  const [loading, setLoading] = useState(false);
  const [prevVisible, setPrevVisible] = useState(visible);
  const [working, setWorking] = useState(false);
  const [hiddenForAndroidPrompt, setHiddenForAndroidPrompt] = useState(false);
  const [capability, setCapability] = useState<BiometricCapability | null>(null);
  const [enrolledProfile, setEnrolledProfile] = useState<
    (BiometricEnrollment & BiometricCapability) | null
  >(null);
  const [feedback, setFeedback] = useState<FeedbackNotice | null>(null);
  const [draftCount, setDraftCount] = useState(0);
  const [itToolsOpen, setItToolsOpen] = useState(false);

  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setLoading(true);
      setFeedback(null);
      setHiddenForAndroidPrompt(false);
      setItToolsOpen(false);
      setDraftCount(countAdvisorIntakeDrafts());
    } else {
      setLoading(false);
      setFeedback(null);
      setHiddenForAndroidPrompt(false);
      setItToolsOpen(false);
    }
  }

  const currentUserId = identityMode ? identitySession.userId(role) : undefined;
  const currentUsername =
    (identityMode ? identitySession.username(role) : undefined) ??
    enrolledProfile?.username ??
    roleDisplayNameVi(role);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void Promise.all([
      biometricAuth.getCapability(),
      identityMode ? biometricAuth.getEnrolledProfile() : Promise.resolve(null),
    ]).then(([cap, profile]) => {
      if (!active) return;
      setCapability(cap);
      const isCurrentEnrolled = Boolean(
        profile &&
          profile.role === role &&
          (!currentUserId || profile.userId === currentUserId),
      );
      setEnrolledProfile(isCurrentEnrolled ? profile : null);
      onStatusChange?.(isCurrentEnrolled);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [currentUserId, identityMode, onStatusChange, role, visible]);

  const isEnrolledForCurrent = Boolean(enrolledProfile);
  const biometricLabel = enrolledProfile?.label ?? capability?.label ?? 'Vân tay / Face ID';
  const biometricShortLabel =
    biometricLabel.toLowerCase().includes('face') ? 'Face ID' : 'Vân tay';
  const biometricIcon = enrolledProfile?.icon ?? capability?.icon ?? 'finger-print-outline';

  const canToggleBiometric = Boolean(
    identityMode &&
      currentUserId &&
      capability?.available &&
      Platform.OS !== 'web' &&
      preferences.deviceMode === 'personal',
  );

  const unavailableReason =
    preferences.deviceMode === 'shared'
      ? 'Đang ở chế độ Máy dùng chung nên khóa tính năng lưu sinh trắc học theo chuẩn RBAC.'
      : Platform.OS === 'web'
      ? 'Mở khóa nhanh bằng Face ID / Vân tay chỉ hỗ trợ trên ứng dụng điện thoại (iOS / Android).'
      : !identityMode
      ? 'Chế độ dữ liệu mẫu ngoại tuyến không kết nối máy chủ Identity nên chưa bật sinh trắc học.'
      : !currentUserId
      ? 'Không tìm thấy mã phiên Identity hợp lệ. Vui lòng đăng nhập lại bằng mật khẩu.'
      : capability && !capability.hasHardware
      ? 'Thiết bị này không có cảm biến vân tay hoặc Face ID.'
      : capability && !capability.isEnrolledOnDevice
      ? `Thiết bị chưa cài đặt ${capability.label}. Vào Cài đặt điện thoại → Bảo mật để thêm trước.`
      : null;

  const handleEnableBiometric = async () => {
    if (working || !identityMode || !currentUserId) return;
    setFeedback(null);
    setWorking(true);
    // On Android (especially Xiaomi/MIUI), RN <Modal> occupies a separate Dialog window above
    // FragmentActivity; hiding it briefly guarantees BiometricPrompt renders cleanly on top.
    const shouldTemporarilyHide = Platform.OS === 'android';
    if (shouldTemporarilyHide) {
      setHiddenForAndroidPrompt(true);
    }
    try {
      const res = await biometricAuth.enrollCurrentAccount({
        role,
        username: currentUsername,
        userId: currentUserId,
        label: capability?.label,
        afterModalClose: shouldTemporarilyHide,
      });
      if (res.ok) {
        hapticSuccess();
        setEnrolledProfile(res.profile);
        onStatusChange?.(true);
        showToast(`Đã bật mở khóa nhanh bằng ${res.profile.label}`, 'success');
        setFeedback({
          tone: 'success',
          text: `Đã bật ${res.profile.label} cho ${res.profile.username}. Khi rời máy, chọn "Khóa nhanh" để mở lại bằng 1 chạm.`,
        });
      } else if (res.cancelled) {
        setFeedback({
          tone: 'info',
          text: `Bạn đã hủy xác thực — chưa bật ${biometricLabel}.`,
        });
      } else {
        hapticError();
        setFeedback({
          tone: 'error',
          text: res.error ?? `Không thể kích hoạt ${biometricLabel} lúc này.`,
        });
      }
    } finally {
      setHiddenForAndroidPrompt(false);
      setWorking(false);
    }
  };

  const handleDisableBiometric = async () => {
    if (working) return;
    hapticSelection();
    setWorking(true);
    try {
      await biometricAuth.clearEnrollment();
      setEnrolledProfile(null);
      onStatusChange?.(false);
      showToast(`Đã tắt ${biometricLabel} trên máy này`, 'info');
      setFeedback({
        tone: 'info',
        text: `Đã tắt ${biometricLabel} trên thiết bị này. Ca làm việc hiện tại vẫn tiếp tục bình thường.`,
      });
    } finally {
      setWorking(false);
    }
  };

  const handleToggleBiometricSwitch = () => {
    if (working || loading) return;
    if (isEnrolledForCurrent) {
      playSwitchTick(false);
      void handleDisableBiometric();
      return;
    }
    if (!canToggleBiometric) {
      playSwitchTick(false);
      if (unavailableReason) {
        setFeedback({ tone: 'info', text: unavailableReason });
      }
      return;
    }
    playSwitchTick(true);
    void handleEnableBiometric();
  };

  const handleToggleHapticSound = () => {
    const next = !preferences.hapticAndSoundEnabled;
    setHapticAndSoundEnabled(next);
    if (next) {
      playSwitchTick(true, true);
      showToast('Đã bật rung Haptic & âm thanh gạt', 'success');
    } else {
      showToast('Đã tắt rung Haptic & âm thanh', 'info');
    }
  };

  const handleCycleTextSize = () => {
    const next = preferences.textScaleMode === 'normal' ? 'large' : 'normal';
    setTextScaleMode(next);
    playSwitchTick(next === 'large');
    showToast(
      next === 'large'
        ? 'Cỡ chữ ngoài xưởng: Lớn (dễ đọc dưới nắng)'
        : 'Cỡ chữ ngoài xưởng: Vừa (mặc định)',
      'info',
    );
  };

  const handleToggleDeviceMode = async () => {
    const next = preferences.deviceMode === 'personal' ? 'shared' : 'personal';
    setDeviceMode(next);
    playSwitchTick(next === 'personal');
    if (next === 'shared' && isEnrolledForCurrent) {
      await biometricAuth.clearEnrollment();
      setEnrolledProfile(null);
      onStatusChange?.(false);
      setFeedback({
        tone: 'info',
        text: 'Đã chuyển sang Máy dùng chung và tự gỡ sinh trắc học đã lưu để đảm bảo an toàn RBAC.',
      });
    }
    showToast(
      next === 'shared'
        ? 'Chế độ thiết bị: Máy dùng chung (không lưu vân tay)'
        : 'Chế độ thiết bị: Máy cá nhân',
      'info',
    );
  };

  const handleCopyDiagnosticCode = async () => {
    const diagCode = `MK3S-${role.slice(0, 3)}-${preferences.themeMode.toUpperCase()}-${Platform.OS.toUpperCase()}-${identityMode ? 'LIVE' : 'DEMO'}-D${draftCount}`;
    const res = await copyOrShareStaffText(diagCode, 'Mã chẩn đoán IT');
    showToast(
      res.ok ? `Đã sao chép mã chẩn đoán: ${diagCode}` : `Mã chẩn đoán IT: ${diagCode}`,
      'info',
    );
  };

  const handleClearDrafts = () => {
    const cleared = clearAllAdvisorIntakeDrafts();
    setDraftCount(0);
    playSwitchTick(false);
    showToast(
      cleared > 0 ? `Đã dọn ${cleared} bản nháp tiếp nhận cục bộ` : 'Không có bản nháp nào cần dọn',
      'success',
    );
  };

  const handleCallManager = async () => {
    playSwitchTick(true);
    const res = await dialCustomerPhone(WORKSHOP_SUPPORT_PHONE);
    if (!res.ok) {
      const copied = await copyOrShareStaffText(WORKSHOP_SUPPORT_PHONE, 'Số điều phối xưởng');
      showToast(
        copied.ok
          ? `Đã sao chép số điều phối xưởng: ${WORKSHOP_SUPPORT_PHONE}`
          : `Hotline điều phối Mekong 3S: ${WORKSHOP_SUPPORT_PHONE}`,
        'info',
      );
    }
  };

  const isNarrow = width < 380;
  const fontLabel = preferences.textScaleMode === 'large' ? 'Lớn' : 'Vừa';
  const deviceLabel = preferences.deviceMode === 'shared' ? 'Máy dùng chung' : 'Máy cá nhân';

  return (
    <Modal
      visible={visible && !hiddenForAndroidPrompt}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (!working) onClose();
      }}
    >
      <View style={[styles.backdrop, { backgroundColor: theme.backdrop }]}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (!working) onClose();
          }}
        />

        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            SHADOWS.modal,
            {
              backgroundColor: theme.canvas,
              borderColor: theme.border,
            },
            stageAnimStyle,
          ]}
        >
          {/* Expanding Haptic Ring on Theme Switch (Animation 3) */}
          <View pointerEvents="none" style={styles.ringOverlay}>
            <Animated.View
              style={[
                styles.hapticRing,
                { borderColor: theme.interactiveAccent },
                ringAnimStyle,
              ]}
            />
          </View>

          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.headerIcon,
                  { backgroundColor: theme.soft, borderColor: theme.border },
                ]}
              >
                <Ionicons
                  name="options-outline"
                  size={19}
                  color={theme.interactiveAccent}
                  accessible={false}
                />
              </View>
              <View style={styles.headerTextWrap}>
                <Text
                  accessibilityRole="header"
                  style={[styles.title, { color: theme.ink }]}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  Cài đặt &amp; Ca làm việc
                </Text>
                <Text
                  style={[styles.subtitle, { color: theme.muted }]}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                  numberOfLines={1}
                >
                  {currentUsername} · {roleDisplayNameVi(role)}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Đóng cài đặt"
              hitSlop={HIT_SLOP}
              disabled={working}
              style={[
                styles.closeBtn,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
              onPress={onClose}
            >
              <Ionicons name="close" size={18} color={theme.ink} accessible={false} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* 1. Compact Muted Staff Badge (Deep muted brand surface, crisp light ink) */}
            <View
              style={[
                styles.staffBadgeCard,
                { borderColor: 'rgba(255, 255, 255, 0.14)' },
              ]}
            >
              <Svg
                pointerEvents="none"
                width="100%"
                height="100%"
                viewBox="0 0 320 84"
                preserveAspectRatio="none"
                style={StyleSheet.absoluteFill}
              >
                <Defs>
                  <LinearGradient
                    id={`bentoBadgeGrad-${theme.key}-${theme.mode}`}
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <Stop offset="0%" stopColor={theme.badgeBg} />
                    <Stop offset="100%" stopColor={theme.badgeBgEnd} />
                  </LinearGradient>
                </Defs>
                <Rect
                  x="0"
                  y="0"
                  width="320"
                  height="84"
                  fill={`url(#bentoBadgeGrad-${theme.key}-${theme.mode})`}
                />
              </Svg>
              <View style={styles.staffBadgeAvatar}>
                <Text
                  style={[styles.staffBadgeInitials, { color: theme.badgeInk }]}
                  maxFontSizeMultiplier={1.15}
                >
                  {staffInitials(currentUsername)}
                </Text>
              </View>
              <View style={styles.staffBadgeMeta}>
                <Text
                  style={[styles.staffBadgeName, { color: theme.badgeInk }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  {currentUsername}
                </Text>
                <Text
                  style={[styles.staffBadgeRole, { color: theme.badgeInk }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  {roleDisplayNameVi(role)} · {theme.label}
                </Text>
              </View>
              <View style={styles.staffLivePill}>
                <View
                  style={[
                    styles.staffLiveDot,
                    { backgroundColor: identityMode ? '#4FD69C' : '#F2C265' },
                  ]}
                />
                <Text
                  style={[styles.staffLiveText, { color: theme.badgeInk }]}
                  maxFontSizeMultiplier={1.1}
                >
                  {identityMode ? 'Live' : 'Mẫu'}
                </Text>
              </View>
            </View>

            {/* 2. Instant 3-Stop Celestial Theme Toggle Card (Thumb-Reach Hero) */}
            <View
              style={[
                styles.cardBlock,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={styles.cardHeaderRow}>
                <Text
                  style={[styles.groupEyebrow, { color: theme.muted }]}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  CHẾ ĐỘ HIỂN THỊ
                </Text>
                <Text
                  style={[styles.activeModeBadge, { color: theme.interactiveAccent }]}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  {themeModeLabelVi(preferences.themeMode)}
                </Text>
              </View>

              <View style={styles.moodSwitchCenter}>
                <MoodThemeSwitch
                  value={preferences.themeMode}
                  onChange={setThemeMode}
                  compact={isNarrow}
                />
              </View>

              <View style={styles.moodCaptionRow}>
                {(['day', 'dusk', 'night'] as const).map((m) => {
                  const active = preferences.themeMode === m;
                  return (
                    <Text
                      key={m}
                      style={[
                        styles.moodCaptionText,
                        { color: active ? theme.ink : theme.muted },
                        active && styles.moodCaptionActive,
                      ]}
                      maxFontSizeMultiplier={1.15}
                    >
                      {themeModeLabelVi(m)}
                    </Text>
                  );
                })}
              </View>
            </View>

            {/* 3. Layout B — 2×2 Bento Command Deck (Real Switches + Consistent › Chevrons) */}
            <View style={styles.bentoGrid}>
              {/* Tile 1: Biometric Quick Unlock (Real Toggle Switch) */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Mở khóa bằng ${biometricLabel}`}
                disabled={working}
                onPress={handleToggleBiometricSwitch}
                style={({ pressed }) => [
                  styles.bentoTile,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    opacity: pressed ? 0.88 : 1,
                  },
                ]}
              >
                <View style={styles.bentoTileTop}>
                  <Text
                    style={[styles.bentoTileTitle, { color: theme.ink }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.15}
                  >
                    {biometricShortLabel}
                  </Text>
                  <BentoToggleSwitch
                    value={isEnrolledForCurrent}
                    loading={loading || working}
                    disabled={!isEnrolledForCurrent && !canToggleBiometric}
                    onColor={theme.success}
                    offColor={theme.switchOffTrack}
                    borderColor={theme.border}
                    accessibilityLabel={`Bật tắt ${biometricLabel}`}
                    onToggle={handleToggleBiometricSwitch}
                  />
                </View>
                <Text
                  style={[styles.bentoTileSub, { color: theme.muted }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.15}
                >
                  {isEnrolledForCurrent
                    ? 'Mở khóa 1 chạm'
                    : canToggleBiometric
                    ? 'Chạm để kích hoạt'
                    : Platform.OS === 'web'
                    ? 'Chỉ trên App'
                    : preferences.deviceMode === 'shared'
                    ? 'Khóa máy chung'
                    : 'Chưa sẵn sàng'}
                </Text>
              </Pressable>

              {/* Tile 2: Haptic & Sound (Real Toggle Switch) */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Rung Haptic và âm thanh"
                onPress={handleToggleHapticSound}
                style={({ pressed }) => [
                  styles.bentoTile,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    opacity: pressed ? 0.88 : 1,
                  },
                ]}
              >
                <View style={styles.bentoTileTop}>
                  <Text
                    style={[styles.bentoTileTitle, { color: theme.ink }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.15}
                  >
                    Rung · Âm
                  </Text>
                  <BentoToggleSwitch
                    value={preferences.hapticAndSoundEnabled}
                    onColor={theme.success}
                    offColor={theme.switchOffTrack}
                    borderColor={theme.border}
                    accessibilityLabel="Bật tắt rung Haptic và âm thanh"
                    onToggle={handleToggleHapticSound}
                  />
                </View>
                <Text
                  style={[styles.bentoTileSub, { color: theme.muted }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.15}
                >
                  Phản hồi chạm
                </Text>
              </Pressable>

              {/* Tile 3: Text Size (Drill-in selector with ›) */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Cỡ chữ ngoài xưởng: ${fontLabel}`}
                onPress={handleCycleTextSize}
                style={({ pressed }) => [
                  styles.bentoTile,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <View style={styles.bentoTileTop}>
                  <Text
                    style={[styles.bentoTileTitle, { color: theme.ink }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.15}
                  >
                    Cỡ chữ
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={theme.muted}
                    accessible={false}
                  />
                </View>
                <Text
                  style={[styles.bentoTileSub, { color: theme.muted }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.15}
                >
                  {fontLabel} · Ngoài xưởng
                </Text>
              </Pressable>

              {/* Tile 4: Device Mode (Drill-in selector with ›) */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Chế độ thiết bị: ${deviceLabel}`}
                onPress={() => void handleToggleDeviceMode()}
                style={({ pressed }) => [
                  styles.bentoTile,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <View style={styles.bentoTileTop}>
                  <Text
                    style={[styles.bentoTileTitle, { color: theme.ink }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.15}
                  >
                    Thiết bị
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={theme.muted}
                    accessible={false}
                  />
                </View>
                <Text
                  style={[styles.bentoTileSub, { color: theme.muted }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.15}
                >
                  {deviceLabel}
                </Text>
              </Pressable>
            </View>

            {/* Optional contextual biometric hint or feedback notice */}
            {!!capability?.androidFaceHint && (
              <View
                style={[
                  styles.noticeBox,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Ionicons
                  name="phone-portrait-outline"
                  size={15}
                  color={theme.interactiveAccent}
                  accessible={false}
                />
                <Text style={[styles.noticeText, { color: theme.muted }]}>
                  {capability.androidFaceHint}
                </Text>
              </View>
            )}

            {feedback && (
              <View
                style={[
                  styles.noticeBox,
                  {
                    backgroundColor:
                      feedback.tone === 'success'
                        ? theme.successSoft
                        : feedback.tone === 'error'
                        ? theme.errorSoft
                        : theme.soft,
                    borderColor:
                      feedback.tone === 'success'
                        ? theme.successBg
                        : feedback.tone === 'error'
                        ? theme.errorBg
                        : theme.border,
                  },
                ]}
              >
                <Ionicons
                  name={
                    feedback.tone === 'success'
                      ? 'checkmark-circle-outline'
                      : feedback.tone === 'error'
                      ? 'alert-circle-outline'
                      : 'information-circle-outline'
                  }
                  size={16}
                  color={
                    feedback.tone === 'success'
                      ? theme.success
                      : feedback.tone === 'error'
                      ? theme.error
                      : theme.interactiveAccent
                  }
                  accessible={false}
                />
                <Text
                  style={[
                    styles.noticeText,
                    {
                      color:
                        feedback.tone === 'success'
                          ? theme.success
                          : feedback.tone === 'error'
                          ? theme.error
                          : theme.ink,
                    },
                  ]}
                >
                  {feedback.text}
                </Text>
              </View>
            )}

            {/* 4. Drill-in Row: Drafts & IT Support (Consistent › chevron) */}
            <View
              style={[
                styles.drillCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Bản nháp và hỗ trợ IT"
                onPress={() => {
                  playSwitchTick(!itToolsOpen);
                  setItToolsOpen((v) => !v);
                }}
                style={({ pressed }) => [
                  styles.drillRow,
                  { opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Text
                  style={[styles.drillRowLabel, { color: theme.ink }]}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  Bản nháp &amp; Hỗ trợ IT
                </Text>
                <View style={styles.drillRowRight}>
                  <Text
                    style={[styles.drillRowValue, { color: theme.muted }]}
                    maxFontSizeMultiplier={1.15}
                  >
                    {draftCount > 0 ? `${draftCount} nháp` : 'Sẵn sàng'}
                  </Text>
                  <Ionicons
                    name={itToolsOpen ? 'chevron-down' : 'chevron-forward'}
                    size={16}
                    color={theme.muted}
                    accessible={false}
                  />
                </View>
              </Pressable>

              {itToolsOpen && (
                <View style={[styles.itExpanded, { borderTopColor: theme.border }]}>
                  <Text style={[styles.itPolicyText, { color: theme.muted }]}>
                    Chuẩn RBAC 1 máy / 1 tài khoản: mỗi lần mở khóa đều xoay vòng phiên trực tiếp với Identity Server và tự gỡ {biometricLabel} khi đăng xuất hẳn.
                  </Text>
                  <View style={styles.itActionRow}>
                    <TouchableOpacity
                      accessibilityRole="button"
                      activeOpacity={0.82}
                      style={[
                        styles.itMiniBtn,
                        { backgroundColor: theme.soft, borderColor: theme.border },
                      ]}
                      onPress={() => void handleCopyDiagnosticCode()}
                    >
                      <Ionicons
                        name="copy-outline"
                        size={14}
                        color={theme.interactiveAccent}
                        accessible={false}
                      />
                      <Text
                        style={[styles.itMiniBtnText, { color: theme.interactiveAccent }]}
                        maxFontSizeMultiplier={1.15}
                      >
                        Copy mã IT
                      </Text>
                    </TouchableOpacity>
                    {draftCount > 0 && (
                      <TouchableOpacity
                        accessibilityRole="button"
                        activeOpacity={0.82}
                        style={[
                          styles.itMiniBtn,
                          { backgroundColor: theme.errorSoft, borderColor: theme.errorBg },
                        ]}
                        onPress={handleClearDrafts}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={14}
                          color={theme.error}
                          accessible={false}
                        />
                        <Text
                          style={[styles.itMiniBtnText, { color: theme.error }]}
                          maxFontSizeMultiplier={1.15}
                        >
                          Dọn {draftCount} nháp
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              )}
            </View>

            {/* Quick Lock drill-in row when biometric is active */}
            {isEnrolledForCurrent && (
              <TouchableOpacity
                accessibilityRole="button"
                disabled={working}
                activeOpacity={0.82}
                style={[
                  styles.quickLockRow,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
                onPress={() => {
                  hapticSelection();
                  onClose();
                  onQuickLock();
                }}
              >
                <Ionicons
                  name={biometricIcon}
                  size={17}
                  color={theme.interactiveAccent}
                  accessible={false}
                />
                <Text
                  style={[styles.quickLockLabel, { color: theme.ink }]}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  Khóa nhanh ca ({biometricShortLabel})
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={theme.muted}
                  accessible={false}
                />
              </TouchableOpacity>
            )}

            {/* 5. Bottom Action Pair: Call Manager (accent) + Sign Out (dedicated dark destructive) */}
            <View style={styles.bottomActionsRow}>
              <TouchableOpacity
                accessibilityRole="button"
                disabled={working}
                activeOpacity={0.82}
                style={[
                  styles.bottomBtn,
                  {
                    backgroundColor: theme.soft,
                    borderColor: theme.border,
                  },
                ]}
                onPress={() => void handleCallManager()}
              >
                <Ionicons
                  name="call-outline"
                  size={16}
                  color={theme.interactiveAccent}
                  accessible={false}
                />
                <Text
                  style={[styles.bottomBtnText, { color: theme.interactiveAccent }]}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  Gọi Quản lý
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                accessibilityRole="button"
                disabled={working}
                activeOpacity={0.82}
                style={[
                  styles.bottomBtn,
                  {
                    backgroundColor: theme.errorSoft,
                    borderColor: theme.errorBg,
                  },
                ]}
                onPress={() => {
                  hapticSelection();
                  onClose();
                  void onSignOut();
                }}
              >
                <Ionicons
                  name="log-out-outline"
                  size={16}
                  color={theme.error}
                  accessible={false}
                />
                <Text
                  style={[styles.bottomBtnText, { color: theme.error }]}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  Đăng xuất
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
  },
  sheet: {
    width: '100%',
    maxWidth: 446,
    maxHeight: '90%',
    borderRadius: RADIUS.modal,
    borderWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.lg,
    overflow: 'hidden',
  },
  ringOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
  },
  hapticRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2.5,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
  },
  headerIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextWrap: {
    flex: 1,
  },
  title: {
    fontFamily: FONTS.extraBold,
    fontSize: 17,
    lineHeight: 22,
  },
  subtitle: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    marginTop: 1,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    gap: SPACING.sm + 2,
    paddingBottom: SPACING.xs,
  },
  staffBadgeCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 2,
  },
  staffBadgeAvatar: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  staffBadgeInitials: {
    fontFamily: FONTS.extraBold,
    fontSize: 15,
    letterSpacing: 0.4,
  },
  staffBadgeMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  staffBadgeName: {
    fontFamily: FONTS.extraBold,
    fontSize: 14.5,
  },
  staffBadgeRole: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    opacity: 0.88,
  },
  staffLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  staffLiveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  staffLiveText: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
  },
  cardBlock: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm + 2,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  groupEyebrow: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
    letterSpacing: 0.7,
  },
  activeModeBadge: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  moodSwitchCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  moodCaptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: SPACING.sm,
  },
  moodCaptionText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
  },
  moodCaptionActive: {
    fontFamily: FONTS.bold,
  },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  bentoTile: {
    width: '48.6%',
    flexGrow: 1,
    minHeight: 78,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    justifyContent: 'space-between',
    gap: SPACING.xs + 2,
  },
  bentoTileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  bentoTileTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    flexShrink: 1,
  },
  bentoTileSub: {
    fontFamily: FONTS.medium,
    fontSize: 12,
  },
  bentoSwitch: {
    width: 44,
    height: 26,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    padding: 2,
    justifyContent: 'center',
  },
  bentoSwitchKnob: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.white,
    boxShadow: '0 2px 5px rgba(0, 0, 0, 0.28)',
  },
  switchLoader: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  noticeText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    lineHeight: 18,
  },
  drillCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  drillRow: {
    minHeight: 48,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  drillRowLabel: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  drillRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  drillRowValue: {
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
  },
  itExpanded: {
    borderTopWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    gap: SPACING.sm,
  },
  itPolicyText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
  },
  itActionRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  itMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  itMiniBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  quickLockRow: {
    minHeight: 46,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  quickLockLabel: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  bottomActionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: 2,
  },
  bottomBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: SPACING.md,
  },
  bottomBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
});
