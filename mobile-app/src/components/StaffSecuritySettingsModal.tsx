// src/components/StaffSecuritySettingsModal.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  type LayoutChangeEvent,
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
import {
  themeModeLabelVi,
  type StaffDeviceMode,
  type TextScaleMode,
} from '../services/staffPreferences';
import { useRoleTheme, useStaffPreferences } from '../theme/RoleThemeContext';
import { COLORS, FONTS, HIT_SLOP, MOTION, RADIUS, SHADOWS, SPACING } from '../theme/tokens';
import { hapticError, hapticSelection, hapticSuccess } from '../utils/haptics';
import { playSwitchTick, preloadMoodSounds } from '../utils/moodSounds';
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

type ExpandedDrawer = 'font' | 'device' | 'drafts' | 'it' | null;

const WORKSHOP_SUPPORT_PHONE = '19001800';
const FEEDBACK_AUTO_HIDE_MS = 3600;

function getCurrentShiftInfo(): { label: string; progressPct: number } {
  const now = new Date();
  const minutes = now.getHours() * 60 + now.getMinutes();
  const label =
    minutes < 12 * 60
      ? 'Ca sáng'
      : minutes < 18 * 60
      ? 'Ca chiều'
      : 'Ca tối';
  // Standard Mekong Auto 3S shift window 08:00 -> 17:30 (570 mins)
  const shiftStart = 8 * 60;
  const shiftDuration = 9.5 * 60;
  const rawPct = ((minutes - shiftStart) / shiftDuration) * 100;
  const progressPct = Math.max(8, Math.min(100, Math.round(rawPct)));
  return { label, progressPct };
}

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
 * Staff Settings Hub — Clean Bento Command Deck:
 *  1. Title & close button (no redundant subtitle)
 *  2. Edge-to-edge muted Staff Card with shift label, "Đang ca" badge & bottom shift hairline
 *  3. 3-Stop Celestial Theme Toggle (Sáng · Chiều dịu · Tối) with native & web audio
 *  4. 2×2 Bento Tiles: Face ID, Rung & âm thanh, Cỡ chữ ›, Thiết bị › (with inline explanations)
 *  5. Separated rows: Bản nháp › and Hỗ trợ IT ›
 *  6. Action row: Khóa nhanh & Gọi quản lý
 *  7. Dedicated bottom Đăng xuất with inline confirmation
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
  const [openDrawer, setOpenDrawer] = useState<ExpandedDrawer>(null);
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [badgeSize, setBadgeSize] = useState({ width: 0, height: 0 });

  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setLoading(true);
      setFeedback(null);
      setHiddenForAndroidPrompt(false);
      setOpenDrawer(null);
      setConfirmingSignOut(false);
      setDraftCount(countAdvisorIntakeDrafts());
    } else {
      setLoading(false);
      setFeedback(null);
      setHiddenForAndroidPrompt(false);
      setOpenDrawer(null);
      setConfirmingSignOut(false);
    }
  }

  const currentUserId = identityMode ? identitySession.userId(role) : undefined;
  const currentUsername =
    (identityMode ? identitySession.username(role) : undefined) ??
    enrolledProfile?.username ??
    roleDisplayNameVi(role);

  useEffect(() => {
    if (!visible) return;
    preloadMoodSounds();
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

  // Auto-hide transient feedback banners after a few seconds so they never clutter the sheet
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => {
      setFeedback(null);
    }, FEEDBACK_AUTO_HIDE_MS);
    return () => clearTimeout(timer);
  }, [feedback]);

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

  const handleBadgeLayout = (event: LayoutChangeEvent) => {
    const { width: w, height: h } = event.nativeEvent.layout;
    if (w > 0 && h > 0 && (Math.abs(w - badgeSize.width) > 0.5 || Math.abs(h - badgeSize.height) > 0.5)) {
      setBadgeSize({ width: w, height: h });
    }
  };

  const handleEnableBiometric = async () => {
    if (working || !identityMode || !currentUserId) return;
    setFeedback(null);
    setWorking(true);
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
          text: `Đã bật ${res.profile.label} cho ${res.profile.username}.`,
        });
      } else if (res.cancelled) {
        setFeedback({
          tone: 'info',
          text: `Đã hủy xác thực — chưa bật ${biometricLabel}.`,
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
        text: `Đã tắt ${biometricLabel}. Ca làm việc hiện tại vẫn tiếp tục bình thường.`,
      });
    } finally {
      setWorking(false);
    }
  };

  const handleToggleBiometricSwitch = () => {
    if (working || loading) return;
    setConfirmingSignOut(false);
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
    setConfirmingSignOut(false);
    const next = !preferences.hapticAndSoundEnabled;
    setHapticAndSoundEnabled(next);
    if (next) {
      playSwitchTick(true, true);
      showToast('Đã bật rung & âm thanh', 'success');
    } else {
      showToast('Đã tắt rung & âm thanh', 'info');
    }
  };

  const handleSelectTextSize = (next: TextScaleMode) => {
    setTextScaleMode(next);
    playSwitchTick(next === 'large');
    setOpenDrawer(null);
    showToast(next === 'large' ? 'Đã chọn cỡ chữ Lớn' : 'Đã chọn cỡ chữ Vừa', 'info');
  };

  const handleSelectDeviceMode = async (next: StaffDeviceMode) => {
    setDeviceMode(next);
    playSwitchTick(next === 'personal');
    setOpenDrawer(null);
    if (next === 'shared' && isEnrolledForCurrent) {
      await biometricAuth.clearEnrollment();
      setEnrolledProfile(null);
      onStatusChange?.(false);
      setFeedback({
        tone: 'info',
        text: 'Đã chuyển sang Máy dùng chung và tự gỡ sinh trắc học đã lưu.',
      });
    }
    showToast(
      next === 'shared' ? 'Đã chuyển sang Máy dùng chung' : 'Đã chuyển sang Máy cá nhân',
      'info',
    );
  };

  const handleToggleDrawer = (target: Exclude<ExpandedDrawer, null>) => {
    setConfirmingSignOut(false);
    const opening = openDrawer !== target;
    playSwitchTick(opening);
    setOpenDrawer(opening ? target : null);
  };

  const handleCopyDiagnosticCode = async () => {
    const diagCode = `MK3S-${role.slice(0, 3)}-${preferences.themeMode.toUpperCase()}-${Platform.OS.toUpperCase()}-${identityMode ? 'LIVE' : 'DEMO'}-D${draftCount}`;
    const res = await copyOrShareStaffText(diagCode, 'Mã hỗ trợ IT');
    showToast(
      res.ok ? `Đã sao chép mã hỗ trợ IT: ${diagCode}` : `Mã hỗ trợ IT: ${diagCode}`,
      'info',
    );
  };

  const handleClearDrafts = () => {
    const cleared = clearAllAdvisorIntakeDrafts();
    setDraftCount(0);
    playSwitchTick(false);
    setOpenDrawer(null);
    showToast(
      cleared > 0 ? `Đã dọn ${cleared} bản nháp cục bộ` : 'Không có bản nháp nào cần dọn',
      'success',
    );
  };

  const handleCallManager = async () => {
    setConfirmingSignOut(false);
    playSwitchTick(true);
    const res = await dialCustomerPhone(WORKSHOP_SUPPORT_PHONE);
    if (!res.ok) {
      const copied = await copyOrShareStaffText(WORKSHOP_SUPPORT_PHONE, 'Số quản lý xưởng');
      showToast(
        copied.ok
          ? `Đã sao chép số quản lý: ${WORKSHOP_SUPPORT_PHONE}`
          : `Hotline quản lý Mekong 3S: ${WORKSHOP_SUPPORT_PHONE}`,
        'info',
      );
    }
  };

  const handleConfirmSignOutPress = () => {
    hapticSelection();
    onClose();
    void onSignOut();
  };

  const isNarrow = width < 380;
  const fontLabel = preferences.textScaleMode === 'large' ? 'Lớn' : 'Vừa';
  const deviceLabel = preferences.deviceMode === 'shared' ? 'Máy dùng chung' : 'Máy cá nhân';
  const shiftInfo = getCurrentShiftInfo();
  const roleColorName = theme.label.split(' · ')[0] ?? theme.label;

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

          {/* 1. Header: Title + Close button only */}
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
              <Text
                accessibilityRole="header"
                style={[styles.title, { color: theme.ink }]}
                numberOfLines={1}
                maxFontSizeMultiplier={MOTION.maxFontScale}
              >
                Cài đặt &amp; Ca làm việc
              </Text>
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
            {/* 2. Staff Account Card & Shift Status (Zero-padding outer container so SVG never clips) */}
            <View
              onLayout={handleBadgeLayout}
              style={[
                styles.staffBadgeCard,
                {
                  backgroundColor: theme.badgeBg,
                  borderColor: 'rgba(255, 255, 255, 0.14)',
                },
              ]}
            >
              {badgeSize.width > 0 && badgeSize.height > 0 && (
                <Svg
                  pointerEvents="none"
                  width={badgeSize.width}
                  height={badgeSize.height}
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
              )}

              <View style={styles.staffBadgeContent}>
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
                    {roleColorName} · {shiftInfo.label}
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
                    {identityMode ? 'Đang ca' : 'Mẫu'}
                  </Text>
                </View>
              </View>

              {/* Thin bottom shift progress bar */}
              <View style={styles.shiftProgressTrack} accessible={false}>
                <View
                  style={[
                    styles.shiftProgressFill,
                    { width: `${shiftInfo.progressPct}%` },
                  ]}
                />
              </View>
            </View>

            {/* 3. Display Mode — 3-Stop Celestial Switch (No redundant top-right mode label) */}
            <View
              style={[
                styles.cardBlock,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text
                style={[styles.groupEyebrow, { color: theme.muted }]}
                maxFontSizeMultiplier={MOTION.maxFontScale}
              >
                CHẾ ĐỘ HIỂN THỊ
              </Text>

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

            {/* 4. 2×2 Bento Quick Grid: Face ID, Rung & âm thanh, Cỡ chữ ›, Thiết bị › */}
            <View style={styles.bentoGrid}>
              {/* Tile 1: Biometric */}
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
                    ? 'Chạm để bật'
                    : Platform.OS === 'web'
                    ? 'Chỉ trên App'
                    : preferences.deviceMode === 'shared'
                    ? 'Khóa máy chung'
                    : 'Chưa sẵn sàng'}
                </Text>
              </Pressable>

              {/* Tile 2: Rung & âm thanh (no redundant subtitle) */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Rung và âm thanh"
                onPress={handleToggleHapticSound}
                style={({ pressed }) => [
                  styles.bentoTile,
                  styles.bentoTileCentered,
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
                    numberOfLines={2}
                    maxFontSizeMultiplier={1.12}
                  >
                    Rung &amp; âm thanh
                  </Text>
                  <BentoToggleSwitch
                    value={preferences.hapticAndSoundEnabled}
                    onColor={theme.success}
                    offColor={theme.switchOffTrack}
                    borderColor={theme.border}
                    accessibilityLabel="Bật tắt rung và âm thanh"
                    onToggle={handleToggleHapticSound}
                  />
                </View>
              </Pressable>

              {/* Tile 3: Cỡ chữ › */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Cỡ chữ: ${fontLabel}`}
                onPress={() => handleToggleDrawer('font')}
                style={({ pressed }) => [
                  styles.bentoTile,
                  {
                    backgroundColor: theme.surface,
                    borderColor: openDrawer === 'font' ? theme.interactiveAccent : theme.border,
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
                    name={openDrawer === 'font' ? 'chevron-down' : 'chevron-forward'}
                    size={16}
                    color={openDrawer === 'font' ? theme.interactiveAccent : theme.muted}
                    accessible={false}
                  />
                </View>
                <Text
                  style={[styles.bentoTileSub, { color: theme.muted }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.15}
                >
                  {fontLabel}
                </Text>
              </Pressable>

              {/* Tile 4: Thiết bị › */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Thiết bị: ${deviceLabel}`}
                onPress={() => handleToggleDrawer('device')}
                style={({ pressed }) => [
                  styles.bentoTile,
                  {
                    backgroundColor: theme.surface,
                    borderColor: openDrawer === 'device' ? theme.interactiveAccent : theme.border,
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
                    name={openDrawer === 'device' ? 'chevron-down' : 'chevron-forward'}
                    size={16}
                    color={openDrawer === 'device' ? theme.interactiveAccent : theme.muted}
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

            {/* Inline selector for Cỡ chữ */}
            {openDrawer === 'font' && (
              <View
                style={[
                  styles.inlineOptionCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                {(
                  [
                    {
                      key: 'normal' as const,
                      title: 'Vừa',
                      desc: 'Cỡ tiêu chuẩn, hiển thị gọn nhiều dòng thông tin.',
                    },
                    {
                      key: 'large' as const,
                      title: 'Lớn',
                      desc: 'Dễ đọc hơn khi thao tác ngoài nắng hoặc dưới đèn xưởng.',
                    },
                  ] as const
                ).map((opt, idx) => {
                  const selected = preferences.textScaleMode === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => handleSelectTextSize(opt.key)}
                      style={[
                        styles.inlineOptionRow,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: theme.border },
                      ]}
                    >
                      <View style={styles.inlineOptionMeta}>
                        <Text style={[styles.inlineOptionTitle, { color: theme.ink }]}>
                          {opt.title}
                        </Text>
                        <Text style={[styles.inlineOptionDesc, { color: theme.muted }]}>
                          {opt.desc}
                        </Text>
                      </View>
                      <Ionicons
                        name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                        size={20}
                        color={selected ? theme.interactiveAccent : theme.muted}
                        accessible={false}
                      />
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* Inline selector for Thiết bị */}
            {openDrawer === 'device' && (
              <View
                style={[
                  styles.inlineOptionCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                {(
                  [
                    {
                      key: 'personal' as const,
                      title: 'Máy cá nhân',
                      desc: 'Cho phép bật Face ID / Vân tay để mở khóa nhanh ca làm việc.',
                    },
                    {
                      key: 'shared' as const,
                      title: 'Máy dùng chung',
                      desc: 'Không lưu sinh trắc học trên máy theo chuẩn bảo mật RBAC.',
                    },
                  ] as const
                ).map((opt, idx) => {
                  const selected = preferences.deviceMode === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => void handleSelectDeviceMode(opt.key)}
                      style={[
                        styles.inlineOptionRow,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: theme.border },
                      ]}
                    >
                      <View style={styles.inlineOptionMeta}>
                        <Text style={[styles.inlineOptionTitle, { color: theme.ink }]}>
                          {opt.title}
                        </Text>
                        <Text style={[styles.inlineOptionDesc, { color: theme.muted }]}>
                          {opt.desc}
                        </Text>
                      </View>
                      <Ionicons
                        name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                        size={20}
                        color={selected ? theme.interactiveAccent : theme.muted}
                        accessible={false}
                      />
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* Transient feedback banner (auto-hides after 3.6s) */}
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

            {/* 5. Separated rows: Bản nháp & Hỗ trợ IT */}
            <View
              style={[
                styles.drillCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              {/* Row A: Bản nháp */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={draftCount > 0 ? `Bản nháp (${draftCount})` : 'Bản nháp'}
                onPress={() => handleToggleDrawer('drafts')}
                style={({ pressed }) => [
                  styles.drillRow,
                  { opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <View style={styles.drillRowLeft}>
                  <Ionicons
                    name="document-text-outline"
                    size={16}
                    color={theme.muted}
                    accessible={false}
                  />
                  <Text
                    style={[styles.drillRowLabel, { color: theme.ink }]}
                    maxFontSizeMultiplier={MOTION.maxFontScale}
                  >
                    {draftCount > 0 ? `Bản nháp (${draftCount})` : 'Bản nháp'}
                  </Text>
                </View>
                <View style={styles.drillRowRight}>
                  {draftCount === 0 && (
                    <Text
                      style={[styles.drillRowValue, { color: theme.muted }]}
                      maxFontSizeMultiplier={1.15}
                    >
                      Trống
                    </Text>
                  )}
                  <Ionicons
                    name={openDrawer === 'drafts' ? 'chevron-down' : 'chevron-forward'}
                    size={16}
                    color={theme.muted}
                    accessible={false}
                  />
                </View>
              </Pressable>

              {openDrawer === 'drafts' && (
                <View style={[styles.itExpanded, { borderTopColor: theme.border }]}>
                  <Text style={[styles.itPolicyText, { color: theme.muted }]}>
                    {draftCount > 0
                      ? `Đang lưu tạm ${draftCount} phiếu tiếp nhận chưa hoàn tất trên máy này (tự hết hạn sau 24 giờ).`
                      : 'Hiện không có bản nháp tiếp nhận nào đang lưu tạm trên thiết bị này.'}
                  </Text>
                  {draftCount > 0 && (
                    <View style={styles.itActionRow}>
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
                          Dọn {draftCount} bản nháp
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              )}

              <View style={[styles.rowHairline, { backgroundColor: theme.border }]} />

              {/* Row B: Hỗ trợ IT */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Hỗ trợ IT"
                onPress={() => handleToggleDrawer('it')}
                style={({ pressed }) => [
                  styles.drillRow,
                  { opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <View style={styles.drillRowLeft}>
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={16}
                    color={theme.muted}
                    accessible={false}
                  />
                  <Text
                    style={[styles.drillRowLabel, { color: theme.ink }]}
                    maxFontSizeMultiplier={MOTION.maxFontScale}
                  >
                    Hỗ trợ IT
                  </Text>
                </View>
                <Ionicons
                  name={openDrawer === 'it' ? 'chevron-down' : 'chevron-forward'}
                  size={16}
                  color={theme.muted}
                  accessible={false}
                />
              </Pressable>

              {openDrawer === 'it' && (
                <View style={[styles.itExpanded, { borderTopColor: theme.border }]}>
                  <Text style={[styles.itPolicyText, { color: theme.muted }]}>
                    Phiên bảo mật RBAC 1 máy / 1 tài khoản — xoay vòng token trực tiếp với Identity Server và tự gỡ {biometricLabel} khi đăng xuất hẳn.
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
                        Sao chép mã hỗ trợ
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>

            {/* 6. Action Row: Khóa nhanh + Gọi quản lý */}
            <View style={styles.supportActionsRow}>
              {isEnrolledForCurrent && (
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={working}
                  activeOpacity={0.82}
                  style={[
                    styles.supportBtn,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                    },
                  ]}
                  onPress={() => {
                    hapticSelection();
                    onClose();
                    onQuickLock();
                  }}
                >
                  <Ionicons
                    name={biometricIcon}
                    size={16}
                    color={theme.interactiveAccent}
                    accessible={false}
                  />
                  <Text
                    style={[styles.supportBtnText, { color: theme.ink }]}
                    maxFontSizeMultiplier={MOTION.maxFontScale}
                  >
                    Khóa nhanh
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                accessibilityRole="button"
                disabled={working}
                activeOpacity={0.82}
                style={[
                  styles.supportBtn,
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
                  style={[styles.supportBtnText, { color: theme.interactiveAccent }]}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  Gọi quản lý
                </Text>
              </TouchableOpacity>
            </View>

            {/* 7. Dedicated Bottom Sign Out with Inline Confirmation */}
            {!confirmingSignOut ? (
              <TouchableOpacity
                accessibilityRole="button"
                disabled={working}
                activeOpacity={0.82}
                style={[
                  styles.signOutBtn,
                  {
                    backgroundColor: theme.errorSoft,
                    borderColor: theme.errorBg,
                  },
                ]}
                onPress={() => {
                  playSwitchTick(false);
                  setConfirmingSignOut(true);
                }}
              >
                <Ionicons
                  name="log-out-outline"
                  size={16}
                  color={theme.error}
                  accessible={false}
                />
                <Text
                  style={[styles.signOutBtnText, { color: theme.error }]}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  Đăng xuất
                </Text>
              </TouchableOpacity>
            ) : (
              <View
                style={[
                  styles.signOutConfirmBox,
                  { backgroundColor: theme.errorSoft, borderColor: theme.errorBg },
                ]}
              >
                <Text
                  style={[styles.signOutConfirmText, { color: theme.error }]}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  Đăng xuất khỏi {currentUsername}?
                  {isEnrolledForCurrent
                    ? ` Thao tác này sẽ tắt ${biometricShortLabel} trên máy này.`
                    : ''}
                </Text>
                <View style={styles.signOutConfirmRow}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    activeOpacity={0.82}
                    style={[
                      styles.signOutCancelBtn,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ]}
                    onPress={() => {
                      playSwitchTick(true);
                      setConfirmingSignOut(false);
                    }}
                  >
                    <Text
                      style={[styles.signOutCancelText, { color: theme.ink }]}
                      maxFontSizeMultiplier={1.15}
                    >
                      Hủy
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    activeOpacity={0.82}
                    style={[
                      styles.signOutProceedBtn,
                      { backgroundColor: theme.error },
                    ]}
                    onPress={handleConfirmSignOutPress}
                  >
                    <Text
                      style={[
                        styles.signOutProceedText,
                        { color: theme.isDark ? '#1A0B0A' : COLORS.white },
                      ]}
                      maxFontSizeMultiplier={1.15}
                    >
                      Đăng xuất ngay
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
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
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontFamily: FONTS.extraBold,
    fontSize: 17,
    lineHeight: 22,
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
  },
  staffBadgeContent: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.md - 2,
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
    fontSize: 15,
  },
  staffBadgeRole: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    opacity: 0.86,
  },
  staffLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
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
  shiftProgressTrack: {
    height: 3,
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  shiftProgressFill: {
    height: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.56)',
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },
  cardBlock: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm + 2,
  },
  groupEyebrow: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
    letterSpacing: 0.7,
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
    minHeight: 74,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md - 2,
    justifyContent: 'space-between',
    gap: SPACING.xs + 2,
  },
  bentoTileCentered: {
    justifyContent: 'center',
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
    lineHeight: 18,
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
    flexShrink: 0,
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
  inlineOptionCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  inlineOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 4,
  },
  inlineOptionMeta: {
    flex: 1,
    gap: 2,
  },
  inlineOptionTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  inlineOptionDesc: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 16,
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
    minHeight: 46,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  drillRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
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
    fontFamily: FONTS.medium,
    fontSize: 12.5,
  },
  rowHairline: {
    height: 1,
    marginHorizontal: SPACING.md,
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
  supportActionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  supportBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: SPACING.md,
  },
  supportBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  signOutBtn: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: SPACING.md,
    marginTop: 2,
  },
  signOutBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
  },
  signOutConfirmBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm + 2,
    marginTop: 2,
  },
  signOutConfirmText: {
    fontFamily: FONTS.semibold,
    fontSize: 13,
    lineHeight: 18,
  },
  signOutConfirmRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  signOutCancelBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutCancelText: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  signOutProceedBtn: {
    flex: 1.2,
    minHeight: 42,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutProceedText: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    color: COLORS.white,
  },
});
