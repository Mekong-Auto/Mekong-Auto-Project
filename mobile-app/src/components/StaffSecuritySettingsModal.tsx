// src/components/StaffSecuritySettingsModal.tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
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
  listAdvisorIntakeDrafts,
  type AdvisorIntakeDraft,
} from '../services/advisorIntakeDraft';
import {
  getNetworkSyncSnapshot,
  identitySession,
  subscribeNetworkIssue,
  type MobileStaffRole,
} from '../services/axiosClient';
import {
  biometricAuth,
  roleDisplayNameVi,
  type BiometricCapability,
  type BiometricEnrollment,
} from '../services/biometricAuth';
import {
  ACCENT_PALETTE_KEYS,
  accentPaletteNameVi,
  handleStaffSignOutPreferences,
  resolveEffectivePaletteKey,
  themeModeLabelVi,
  type AccentPaletteChoice,
  type AccentPaletteKey,
  type StaffDeviceMode,
  type TextScaleMode,
} from '../services/staffPreferences';
import { useRoleTheme, useStaffPreferences } from '../theme/RoleThemeContext';
import { COLORS, FONTS, MOTION, RADIUS, ROLE_THEMES_BY_MODE, SHADOWS, SPACING } from '../theme/tokens';
import { hapticError, hapticSelection, hapticSuccess } from '../utils/haptics';
import { playSwitchTick, preloadMoodSounds, stopAllMoodSounds } from '../utils/moodSounds';
import { copyOrShareStaffText, dialCustomerPhone, staffInitials } from '../utils/staffQuickActions';
import { useToast } from './LiquidToast';
import { MoodThemeSwitch } from './MoodThemeSwitch';
import { useThemeDepthTransition } from './ThemeTransitionStage';

export interface PendingWorkSummaryItem {
  id: string;
  kind: 'draft' | 'task';
  title: string;
  detail?: string;
}

export interface StaffSecuritySettingsModalProps {
  visible: boolean;
  role: MobileStaffRole;
  identityMode: boolean;
  pendingWorkItems?: readonly PendingWorkSummaryItem[];
  realtimeConnected?: boolean;
  onClose: () => void;
  onQuickLock: () => void;
  onSignOut: () => void | Promise<void>;
  onStatusChange?: (enrolled: boolean) => void;
}

type FeedbackNotice = {
  tone: 'success' | 'info' | 'error';
  text: string;
};

type ExpandedDrawer = 'account' | 'font' | 'device' | 'drafts' | 'it' | null;

const WORKSHOP_SUPPORT_PHONE = '19001800';
const FEEDBACK_AUTO_HIDE_MS = 3600;
const SWITCH_HIT_SLOP = { top: 10, bottom: 10, left: 6, right: 6 } as const;

function formatTimeVi(timestampMs: number): string {
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatTimeDateVi(timestampMs: number): string {
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} · ${dd}/${mo}/${date.getFullYear()}`;
}

function describeAdvisorDraft(draft: AdvisorIntakeDraft): PendingWorkSummaryItem {
  const parts: string[] = [];
  if (draft.photos.length > 0) parts.push(`${draft.photos.length} ảnh`);
  if (draft.initialSymptoms.trim()) {
    const clean = draft.initialSymptoms.trim();
    parts.push(clean.length > 36 ? `${clean.slice(0, 36)}…` : clean);
  }
  return {
    id: `draft:${draft.vin}`,
    kind: 'draft',
    title: `Nháp tiếp nhận · ${draft.vin}`,
    detail: parts.length > 0 ? parts.join(' · ') : 'Lưu tạm trên máy',
  };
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
  const knobX = useSharedValue(value ? 16 : 0);

  useEffect(() => {
    knobX.set(
      withTiming(value ? 16 : 0, {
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
      hitSlop={SWITCH_HIT_SLOP}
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
 * Staff Settings Hub — Phase 1 + Phase 2 (100% Real Data, Zero Mocked APIs):
 *  - Header: "Cài đặt" + "Khóa nhanh" (beside close when biometric enrolled) + >= 44px Close
 *  - Tappable Staff Card -> real Identity session details (displayName, department, email, phone, session times)
 *  - Live Sync / Network Status strip backed by axiosClient real HTTP/WS state
 *  - Compact 3-Stop Celestial Theme Switch + Compact 2×2 Bento Grid ("Rung & âm" single line)
 *  - Separated "Bản nháp" & "Hỗ trợ IT" rows
 *  - "Gọi quản lý" separated clearly from "Đăng xuất" with real pending-work / draft checklist
 */
export function StaffSecuritySettingsModal({
  visible,
  role,
  identityMode,
  pendingWorkItems = [],
  realtimeConnected = false,
  onClose,
  onQuickLock,
  onSignOut,
  onStatusChange,
}: StaffSecuritySettingsModalProps) {
  const theme = useRoleTheme();
  const {
    preferences,
    textScaleMultiplier,
    setThemeMode,
    setHapticAndSoundEnabled,
    setTextScaleMode,
    setDeviceMode,
    setRoleAccentPalette,
  } = useStaffPreferences();
  const { showToast } = useToast();
  const { width } = useWindowDimensions();
  const { stageAnimStyle, ringAnimStyle } = useThemeDepthTransition();
  const syncState = useSyncExternalStore(
    subscribeNetworkIssue,
    getNetworkSyncSnapshot,
    getNetworkSyncSnapshot,
  );

  const [loading, setLoading] = useState(false);
  const [prevVisible, setPrevVisible] = useState(visible);
  const [working, setWorking] = useState(false);
  const exitingRef = useRef(false);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hiddenForAndroidPrompt, setHiddenForAndroidPrompt] = useState(false);
  const [capability, setCapability] = useState<BiometricCapability | null>(null);
  const [enrolledProfile, setEnrolledProfile] = useState<
    (BiometricEnrollment & BiometricCapability) | null
  >(null);
  const [feedback, setFeedback] = useState<FeedbackNotice | null>(null);
  const [localDrafts, setLocalDrafts] = useState<AdvisorIntakeDraft[]>([]);
  const [openDrawer, setOpenDrawer] = useState<ExpandedDrawer>(null);
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [badgeSize, setBadgeSize] = useState({ width: 0, height: 0 });

  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setLoading(true);
      setWorking(false);
      setFeedback(null);
      setHiddenForAndroidPrompt(false);
      setOpenDrawer(null);
      setConfirmingSignOut(false);
      setLocalDrafts(role === 'SERVICE_ADVISOR' ? listAdvisorIntakeDrafts() : []);
    } else {
      setLoading(false);
      setFeedback(null);
      setHiddenForAndroidPrompt(false);
      setOpenDrawer(null);
      setConfirmingSignOut(false);
    }
  }

  const sessionProfile = identityMode ? identitySession.profile(role) : null;
  const currentUserId = sessionProfile?.userId ?? (identityMode ? identitySession.userId(role) : undefined);
  const signedInUsername =
    sessionProfile?.username ??
    (identityMode ? identitySession.username(role) : undefined) ??
    enrolledProfile?.username;
  const roleTitle = roleDisplayNameVi(role);
  const currentUsername = sessionProfile?.displayName ?? signedInUsername ?? roleTitle;
  const showRoleSubtitle = Boolean(
    (sessionProfile?.displayName || signedInUsername) && currentUsername !== roleTitle,
  );

  const draftCount = localDrafts.length;

  const allPendingItems = useMemo<PendingWorkSummaryItem[]>(() => {
    const draftEntries =
      role === 'SERVICE_ADVISOR' ? localDrafts.map(describeAdvisorDraft) : [];
    const seen = new Set<string>();
    const combined: PendingWorkSummaryItem[] = [];
    for (const item of [...draftEntries, ...pendingWorkItems]) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      combined.push(item);
    }
    return combined;
  }, [localDrafts, pendingWorkItems, role]);

  useEffect(() => {
    if (visible) {
      exitingRef.current = false;
    }
  }, [visible]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) {
        clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, []);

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
      ? 'Máy dùng chung không lưu sinh trắc học để bảo mật.'
      : Platform.OS === 'web'
      ? 'Mở khóa nhanh bằng Face ID / Vân tay chỉ hỗ trợ trên ứng dụng điện thoại (iOS / Android).'
      : !identityMode
      ? 'Chế độ dữ liệu mẫu không kết nối máy chủ nên chưa bật sinh trắc học.'
      : !currentUserId
      ? 'Không tìm thấy phiên đăng nhập hợp lệ. Vui lòng đăng nhập lại bằng mật khẩu.'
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
        username: signedInUsername ?? currentUsername,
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
        text: `Đã tắt ${biometricLabel}. Phiên làm việc hiện tại vẫn tiếp tục bình thường.`,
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
      showToast('Đã bật rung & âm', 'success');
    } else {
      showToast('Đã tắt rung & âm', 'info');
    }
  };

  const handleSelectTextSize = (next: TextScaleMode) => {
    setTextScaleMode(next);
    playSwitchTick(next === 'large');
    setOpenDrawer(null);
    showToast(next === 'large' ? 'Đã chọn cỡ chữ Lớn' : 'Đã chọn cỡ chữ Vừa', 'info');
  };

  const handleSelectDeviceMode = async (next: StaffDeviceMode) => {
    const hadCustomPalette =
      preferences.deviceMode !== 'shared' &&
      resolveEffectivePaletteKey(role, preferences) !== role;
    setDeviceMode(next);
    playSwitchTick(next === 'personal');
    setOpenDrawer(null);
    if (next === 'shared') {
      const hadBiometric = isEnrolledForCurrent;
      if (hadBiometric) {
        await biometricAuth.clearEnrollment();
        setEnrolledProfile(null);
        onStatusChange?.(false);
      }
      if (hadBiometric && hadCustomPalette) {
        setFeedback({
          tone: 'info',
          text: 'Đã chuyển sang Máy dùng chung, gỡ sinh trắc học và đặt lại tông màu mặc định.',
        });
      } else if (hadBiometric) {
        setFeedback({
          tone: 'info',
          text: 'Đã chuyển sang Máy dùng chung và tự gỡ sinh trắc học đã lưu.',
        });
      } else if (hadCustomPalette) {
        setFeedback({
          tone: 'info',
          text: 'Đã chuyển sang Máy dùng chung và trả tông màu về mặc định của vai trò.',
        });
      }
    }
    showToast(
      next === 'shared'
        ? hadCustomPalette
          ? 'Máy dùng chung · Đã trả về màu mặc định'
          : 'Đã chuyển sang Máy dùng chung'
        : 'Đã chuyển sang Máy cá nhân',
      'info',
    );
  };

  const effectivePaletteKey: AccentPaletteKey = resolveEffectivePaletteKey(role, preferences);
  const isUsingCustomPalette = effectivePaletteKey !== role;

  const handleSelectAccentPalette = (choice: AccentPaletteChoice) => {
    setConfirmingSignOut(false);
    if (preferences.deviceMode === 'shared') {
      playSwitchTick(false);
      setFeedback({
        tone: 'info',
        text: 'Chế độ Máy dùng chung luôn giữ tông màu mặc định của vai trò. Đổi sang Máy cá nhân để tùy chọn màu.',
      });
      return;
    }
    const targetKey: AccentPaletteKey = choice === 'auto' ? role : choice;
    if (targetKey === effectivePaletteKey) {
      playSwitchTick(true);
      return;
    }
    setRoleAccentPalette(role, choice);
    playSwitchTick(true);
    const toneName = accentPaletteNameVi(targetKey);
    showToast(
      targetKey === role
        ? `Đã đặt tông ${toneName} (Mặc định)`
        : `Đã đổi sang tông màu ${toneName}`,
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
    setLocalDrafts([]);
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

  const runAfterModalDetach = (task: () => void | Promise<void>) => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    setWorking(true);
    stopAllMoodSounds();
    onClose();

    const execute = () => {
      exitTimerRef.current = null;
      Promise.resolve()
        .then(() => task())
        .catch(() => {
          exitingRef.current = false;
          setWorking(false);
        });
    };

    // On Android (especially Xiaomi/MIUI with Fabric + react-native-screens),
    // wait briefly for the native Modal Dialog window to detach before router.replace
    // destroys the parent screen fragment, preventing rapid sign-out crashes.
    if (Platform.OS === 'android') {
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
      exitTimerRef.current = setTimeout(execute, 160);
    } else {
      execute();
    }
  };

  const handleQuickLockPress = () => {
    hapticSelection();
    runAfterModalDetach(() => onQuickLock());
  };

  const handleConfirmSignOutPress = () => {
    hapticSelection();
    handleStaffSignOutPreferences();
    runAfterModalDetach(() => onSignOut());
  };

  const isNarrow = width < 380;
  const fs = (base: number) => Math.round(base * textScaleMultiplier * 10) / 10;
  const secondaryInk = theme.ink3;
  const fontLabel = preferences.textScaleMode === 'large' ? 'Lớn' : 'Vừa';
  const deviceLabel = preferences.deviceMode === 'shared' ? 'Máy dùng chung' : 'Máy cá nhân';

  const accountDetailRows: { label: string; value: string }[] = [];
  if (sessionProfile) {
    if (sessionProfile.displayName) {
      accountDetailRows.push({ label: 'Họ tên', value: sessionProfile.displayName });
    }
    if (sessionProfile.username) {
      accountDetailRows.push({ label: 'Tài khoản', value: sessionProfile.username });
    }
    accountDetailRows.push({ label: 'Chức danh', value: roleTitle });
    if (sessionProfile.department) {
      accountDetailRows.push({ label: 'Phòng ban', value: sessionProfile.department });
    }
    if (sessionProfile.email) {
      accountDetailRows.push({ label: 'Email', value: sessionProfile.email });
    }
    if (sessionProfile.phone) {
      accountDetailRows.push({ label: 'Số điện thoại', value: sessionProfile.phone });
    }
    if (sessionProfile.signedInAt > 0) {
      accountDetailRows.push({
        label: 'Đăng nhập lúc',
        value: formatTimeDateVi(sessionProfile.signedInAt),
      });
    }
    if (sessionProfile.expiresAt > 0) {
      accountDetailRows.push({
        label: 'Làm mới phiên',
        value: `Tự động (mốc ${formatTimeVi(sessionProfile.expiresAt)})`,
      });
    }
  }

  // Real sync / network status presentation
  const syncDotColor = !identityMode
    ? theme.warning
    : syncState.issue
    ? theme.error
    : theme.success;
  const syncPrimaryText = !identityMode
    ? 'Đang dùng dữ liệu mẫu (ngoại tuyến)'
    : syncState.issue
    ? 'Mất kết nối máy chủ'
    : syncState.lastSyncedAt
    ? `Đã đồng bộ lúc ${formatTimeVi(syncState.lastSyncedAt)}${realtimeConnected ? ' · Trực tiếp' : ''}`
    : `Đã kết nối máy chủ${realtimeConnected ? ' · Trực tiếp' : ''}`;

  const visiblePending = allPendingItems.slice(0, 4);
  const hiddenPendingCount = Math.max(0, allPendingItems.length - visiblePending.length);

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
      <View
        style={[
          styles.backdrop,
          isNarrow && styles.backdropCompact,
          { backgroundColor: theme.backdrop },
        ]}
      >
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
            isNarrow && styles.sheetCompact,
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

          {/* 1. Header: "Cài đặt" + "Khóa nhanh" (when biometric enrolled) + 44px Close */}
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <Text
                accessibilityRole="header"
                style={[styles.title, { color: theme.ink, fontSize: fs(18) }]}
                numberOfLines={1}
                maxFontSizeMultiplier={MOTION.maxFontScale}
              >
                Cài đặt
              </Text>
            </View>

            <View style={styles.headerRight}>
              {isEnrolledForCurrent && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Khóa nhanh phiên làm việc"
                  disabled={working}
                  activeOpacity={0.82}
                  style={[
                    styles.headerQuickLockBtn,
                    { backgroundColor: theme.soft, borderColor: theme.border },
                  ]}
                  onPress={handleQuickLockPress}
                >
                  <Ionicons
                    name={biometricIcon}
                    size={16}
                    color={theme.interactiveAccent}
                    accessible={false}
                  />
                  <Text
                    style={[
                      styles.headerQuickLockText,
                      { color: theme.interactiveAccent, fontSize: fs(12.5) },
                    ]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.1}
                  >
                    Khóa nhanh
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Đóng cài đặt"
                disabled={working}
                style={[
                  styles.closeBtn,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
                onPress={onClose}
              >
                <Ionicons name="close" size={19} color={theme.ink} accessible={false} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* 2. Tappable Staff Account Card -> Real Identity Session Details */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Chi tiết tài khoản ${currentUsername}`}
              accessibilityState={{ expanded: openDrawer === 'account' }}
              onLayout={handleBadgeLayout}
              onPress={() => handleToggleDrawer('account')}
              style={({ pressed }) => [
                styles.staffBadgeCard,
                {
                  backgroundColor: theme.badgeBg,
                  borderColor:
                    openDrawer === 'account'
                      ? theme.interactiveAccent
                      : 'rgba(255, 255, 255, 0.16)',
                  opacity: pressed ? 0.92 : 1,
                },
              ]}
            >
              {badgeSize.width > 0 && badgeSize.height > 0 && (
                <Svg
                  pointerEvents="none"
                  width={badgeSize.width}
                  height={badgeSize.height}
                  viewBox="0 0 320 80"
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
                    height="80"
                    fill={`url(#bentoBadgeGrad-${theme.key}-${theme.mode})`}
                  />
                </Svg>
              )}

              <View style={styles.staffBadgeContent}>
                <View style={styles.staffBadgeAvatar}>
                  <Text
                    style={[styles.staffBadgeInitials, { color: theme.badgeInk, fontSize: fs(14) }]}
                    maxFontSizeMultiplier={1.15}
                  >
                    {staffInitials(currentUsername)}
                  </Text>
                </View>

                <View style={styles.staffBadgeMeta}>
                  <Text
                    style={[styles.staffBadgeName, { color: theme.badgeInk, fontSize: fs(15) }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={MOTION.maxFontScale}
                  >
                    {currentUsername}
                  </Text>
                  {showRoleSubtitle && (
                    <Text
                      style={[styles.staffBadgeRole, { color: theme.badgeInk, fontSize: fs(12.5) }]}
                      numberOfLines={1}
                      maxFontSizeMultiplier={MOTION.maxFontScale}
                    >
                      {roleTitle}
                    </Text>
                  )}
                </View>

                <View style={styles.staffRightGroup}>
                  {identityMode && (
                    <View style={styles.staffLivePill}>
                      <View
                        style={[
                          styles.staffLiveDot,
                          { backgroundColor: '#4FD69C' },
                        ]}
                      />
                      <Text
                        style={[styles.staffLiveText, { color: theme.badgeInk, fontSize: fs(11.5) }]}
                        maxFontSizeMultiplier={1.1}
                      >
                        Trực tuyến
                      </Text>
                    </View>
                  )}
                  <Ionicons
                    name={openDrawer === 'account' ? 'chevron-down' : 'chevron-forward'}
                    size={16}
                    color={theme.badgeInk}
                    accessible={false}
                  />
                </View>
              </View>
            </Pressable>

            {/* Expandable Real Session Details Drawer (zero fake shift fields) */}
            {openDrawer === 'account' && (
              <View
                style={[
                  styles.accountDetailsCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                {accountDetailRows.length > 0 ? (
                  accountDetailRows.map((row, idx) => (
                    <View
                      key={row.label}
                      style={[
                        styles.accountDetailRow,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: theme.border },
                      ]}
                    >
                      <Text
                        style={[styles.accountDetailLabel, { color: secondaryInk, fontSize: fs(12) }]}
                      >
                        {row.label}
                      </Text>
                      <Text
                        style={[styles.accountDetailValue, { color: theme.ink, fontSize: fs(12.5) }]}
                        numberOfLines={1}
                      >
                        {row.value}
                      </Text>
                    </View>
                  ))
                ) : (
                  <Text
                    style={[styles.accountDemoNote, { color: secondaryInk, fontSize: fs(12) }]}
                  >
                    Đang dùng dữ liệu mẫu ngoại tuyến — chưa đăng nhập máy chủ.
                  </Text>
                )}
              </View>
            )}

            {/* 2b. Real Sync / Network Status Strip */}
            <View
              accessibilityRole="text"
              style={[
                styles.syncStrip,
                {
                  backgroundColor: syncState.issue && identityMode ? theme.errorSoft : theme.surface,
                  borderColor: syncState.issue && identityMode ? theme.errorBg : theme.border,
                },
              ]}
            >
              <View style={[styles.syncDot, { backgroundColor: syncDotColor }]} />
              <View style={styles.syncTextWrap}>
                <Text
                  style={[
                    styles.syncText,
                    {
                      color: syncState.issue && identityMode ? theme.error : secondaryInk,
                      fontSize: fs(12),
                    },
                  ]}
                  numberOfLines={1}
                >
                  {syncPrimaryText}
                </Text>
                {!!syncState.issue && identityMode && (
                  <Text
                    style={[styles.syncDetailText, { color: theme.error, fontSize: fs(11.5) }]}
                    numberOfLines={2}
                  >
                    {syncState.issue}
                  </Text>
                )}
              </View>
            </View>

            {/* 3. Unified Display Mode + 3-Tone Role Palette Card (Layout A) */}
            <View
              style={[
                styles.cardBlock,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text
                style={[styles.groupEyebrow, { color: secondaryInk, fontSize: fs(11.5) }]}
                maxFontSizeMultiplier={MOTION.maxFontScale}
              >
                GIAO DIỆN HIỂN THỊ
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
                        { color: active ? theme.ink : secondaryInk, fontSize: fs(12) },
                        active && styles.moodCaptionActive,
                      ]}
                      maxFontSizeMultiplier={1.15}
                    >
                      {themeModeLabelVi(m)}
                    </Text>
                  );
                })}
              </View>

              {/* Hairline divider + One-Tap 3-Tone Palette Selector */}
              <View style={[styles.toneDivider, { backgroundColor: theme.border }]} />

              <View style={styles.toneHeaderRow}>
                <Text
                  style={[styles.toneSectionLabel, { color: secondaryInk, fontSize: fs(11.5) }]}
                  maxFontSizeMultiplier={1.15}
                >
                  TÔNG MÀU
                </Text>
                {preferences.deviceMode === 'shared' ? (
                  <Text
                    style={[styles.toneStatusHint, { color: secondaryInk, fontSize: fs(11.5) }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.1}
                  >
                    Máy dùng chung
                  </Text>
                ) : isUsingCustomPalette ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Đặt lại tông màu mặc định theo vai trò"
                    hitSlop={8}
                    onPress={() => handleSelectAccentPalette('auto')}
                    style={({ pressed }) => [styles.toneResetBtn, pressed && { opacity: 0.7 }]}
                  >
                    <Text
                      style={[
                        styles.toneResetText,
                        { color: theme.interactiveAccent, fontSize: fs(11.5) },
                      ]}
                      maxFontSizeMultiplier={1.1}
                    >
                      Về mặc định
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <View
                accessibilityRole="radiogroup"
                accessibilityLabel="Chọn tông màu giao diện"
                style={styles.toneRow}
              >
                {ACCENT_PALETTE_KEYS.map((toneKey) => {
                  const palettePreview = ROLE_THEMES_BY_MODE[preferences.themeMode][toneKey];
                  const selected = effectivePaletteKey === toneKey;
                  const isRoleDefault = toneKey === role;
                  const lockedByShared = preferences.deviceMode === 'shared' && !isRoleDefault;
                  const swatchColor = palettePreview.isDark
                    ? palettePreview.interactiveAccent
                    : palettePreview.primary;
                  const toneLabel = accentPaletteNameVi(toneKey);

                  return (
                    <Pressable
                      key={toneKey}
                      accessibilityRole="radio"
                      accessibilityLabel={`${toneLabel}${isRoleDefault ? ' (Mặc định)' : ''}`}
                      accessibilityState={{ checked: selected, disabled: lockedByShared }}
                      onPress={() => handleSelectAccentPalette(toneKey)}
                      style={({ pressed }) => [
                        styles.tonePill,
                        {
                          backgroundColor: selected ? theme.soft : theme.mist,
                          borderColor: selected ? theme.interactiveAccent : theme.border,
                          borderWidth: selected ? 1.5 : 1,
                          opacity: lockedByShared ? 0.48 : pressed ? 0.85 : 1,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.toneSwatch,
                          {
                            backgroundColor: swatchColor,
                            borderColor: palettePreview.accent,
                          },
                        ]}
                      >
                        {selected && (
                          <Ionicons
                            name="checkmark"
                            size={12}
                            color={palettePreview.isDark ? '#0B1315' : COLORS.white}
                            accessible={false}
                          />
                        )}
                      </View>
                      <Text
                        style={[
                          styles.tonePillLabel,
                          { color: selected ? theme.ink : secondaryInk, fontSize: fs(12) },
                          selected && styles.tonePillLabelActive,
                        ]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.85}
                        maxFontSizeMultiplier={1.1}
                      >
                        {toneLabel}
                      </Text>
                      <Text
                        style={[
                          styles.toneDefaultTag,
                          {
                            color: selected ? theme.interactiveAccent : secondaryInk,
                            fontSize: fs(10.5),
                            opacity: isRoleDefault ? 1 : 0,
                          },
                        ]}
                        numberOfLines={1}
                        maxFontSizeMultiplier={1.08}
                        accessible={isRoleDefault}
                      >
                        Mặc định
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 4. Compact 2×2 Bento Grid (minHeight 56 >= 44px; perfectly aligned centered switches) */}
            <View style={styles.bentoGrid}>
              {/* Tile 1: Biometric */}
              {(() => {
                const biometricHint =
                  isEnrolledForCurrent || canToggleBiometric
                    ? null
                    : Platform.OS === 'web'
                    ? 'Chỉ trên App'
                    : preferences.deviceMode === 'shared'
                    ? 'Khóa máy chung'
                    : 'Chưa sẵn sàng';
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Mở khóa bằng ${biometricLabel}`}
                    disabled={working}
                    onPress={handleToggleBiometricSwitch}
                    style={({ pressed }) => [
                      styles.bentoTile,
                      styles.bentoTileRow,
                      {
                        backgroundColor: theme.surface,
                        borderColor: theme.border,
                        opacity: pressed ? 0.88 : 1,
                      },
                    ]}
                  >
                    <View style={styles.bentoTileMeta}>
                      <Text
                        style={[styles.bentoTileTitle, { color: theme.ink, fontSize: fs(13.5) }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.86}
                        maxFontSizeMultiplier={1.12}
                      >
                        {biometricShortLabel}
                      </Text>
                      {biometricHint && (
                        <Text
                          style={[styles.bentoTileSub, { color: secondaryInk, fontSize: fs(11.5) }]}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.85}
                          maxFontSizeMultiplier={1.1}
                        >
                          {biometricHint}
                        </Text>
                      )}
                    </View>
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
                  </Pressable>
                );
              })()}

              {/* Tile 2: Rung & âm (strict single line, switch aligned 1:1 with Tile 1) */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Rung và âm"
                onPress={handleToggleHapticSound}
                style={({ pressed }) => [
                  styles.bentoTile,
                  styles.bentoTileRow,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    opacity: pressed ? 0.88 : 1,
                  },
                ]}
              >
                <View style={styles.bentoTileMeta}>
                  <Text
                    style={[styles.bentoTileTitle, { color: theme.ink, fontSize: fs(13) }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.86}
                    maxFontSizeMultiplier={1.12}
                  >
                    Rung &amp; âm
                  </Text>
                </View>
                <BentoToggleSwitch
                  value={preferences.hapticAndSoundEnabled}
                  onColor={theme.success}
                  offColor={theme.switchOffTrack}
                  borderColor={theme.border}
                  accessibilityLabel="Bật tắt rung và âm"
                  onToggle={handleToggleHapticSound}
                />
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
                    style={[styles.bentoTileTitle, { color: theme.ink, fontSize: fs(13.5) }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.12}
                  >
                    Cỡ chữ
                  </Text>
                  <Ionicons
                    name={openDrawer === 'font' ? 'chevron-down' : 'chevron-forward'}
                    size={16}
                    color={openDrawer === 'font' ? theme.interactiveAccent : secondaryInk}
                    accessible={false}
                  />
                </View>
                <Text
                  style={[styles.bentoTileSub, { color: secondaryInk, fontSize: fs(12) }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.12}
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
                    style={[styles.bentoTileTitle, { color: theme.ink, fontSize: fs(13.5) }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.12}
                  >
                    Thiết bị
                  </Text>
                  <Ionicons
                    name={openDrawer === 'device' ? 'chevron-down' : 'chevron-forward'}
                    size={16}
                    color={openDrawer === 'device' ? theme.interactiveAccent : secondaryInk}
                    accessible={false}
                  />
                </View>
                <Text
                  style={[styles.bentoTileSub, { color: secondaryInk, fontSize: fs(12) }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.12}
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
                      desc: 'Chữ lớn dễ đọc hơn khi đứng ngoài nắng hoặc dưới đèn xưởng.',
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
                        <Text style={[styles.inlineOptionTitle, { color: theme.ink, fontSize: fs(13.5) }]}>
                          {opt.title}
                        </Text>
                        <Text style={[styles.inlineOptionDesc, { color: secondaryInk, fontSize: fs(12) }]}>
                          {opt.desc}
                        </Text>
                      </View>
                      <Ionicons
                        name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                        size={20}
                        color={selected ? theme.interactiveAccent : secondaryInk}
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
                      desc: 'Lưu riêng giao diện theo từng tài khoản và cho phép mở khóa Face ID / Vân tay.',
                    },
                    {
                      key: 'shared' as const,
                      title: 'Máy dùng chung',
                      desc: 'Không lưu sinh trắc học; tự đặt lại toàn bộ giao diện về mặc định khi đăng xuất.',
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
                        <Text style={[styles.inlineOptionTitle, { color: theme.ink, fontSize: fs(13.5) }]}>
                          {opt.title}
                        </Text>
                        <Text style={[styles.inlineOptionDesc, { color: secondaryInk, fontSize: fs(12) }]}>
                          {opt.desc}
                        </Text>
                      </View>
                      <Ionicons
                        name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                        size={20}
                        color={selected ? theme.interactiveAccent : secondaryInk}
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
                      fontSize: fs(12.5),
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
                <Text style={[styles.noticeText, { color: secondaryInk, fontSize: fs(12.5) }]}>
                  {capability.androidFaceHint}
                </Text>
              </View>
            )}

            {/* 5. Separated rows: Bản nháp & Hỗ trợ IT (minHeight >= 44px) */}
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
                    color={secondaryInk}
                    accessible={false}
                  />
                  <Text
                    style={[styles.drillRowLabel, { color: theme.ink, fontSize: fs(13.5) }]}
                    maxFontSizeMultiplier={MOTION.maxFontScale}
                  >
                    {draftCount > 0 ? `Bản nháp (${draftCount})` : 'Bản nháp'}
                  </Text>
                </View>
                <View style={styles.drillRowRight}>
                  {draftCount === 0 && (
                    <Text
                      style={[styles.drillRowValue, { color: secondaryInk, fontSize: fs(12.5) }]}
                      maxFontSizeMultiplier={1.15}
                    >
                      Trống
                    </Text>
                  )}
                  <Ionicons
                    name={openDrawer === 'drafts' ? 'chevron-down' : 'chevron-forward'}
                    size={16}
                    color={secondaryInk}
                    accessible={false}
                  />
                </View>
              </Pressable>

              {openDrawer === 'drafts' && (
                <View style={[styles.itExpanded, { borderTopColor: theme.border }]}>
                  {draftCount > 0 ? (
                    <>
                      <Text style={[styles.itPolicyText, { color: secondaryInk, fontSize: fs(12) }]}>
                        Đang lưu tạm {draftCount} phiếu tiếp nhận trên máy (tự hết hạn sau 24 giờ):
                      </Text>
                      {localDrafts.slice(0, 4).map((draft) => {
                        const info = describeAdvisorDraft(draft);
                        return (
                          <View
                            key={info.id}
                            style={[styles.draftLineItem, { borderColor: theme.border }]}
                          >
                            <Text
                              style={[styles.draftLineTitle, { color: theme.ink, fontSize: fs(12.5) }]}
                              numberOfLines={1}
                            >
                              {draft.vin}
                            </Text>
                            {!!info.detail && (
                              <Text
                                style={[styles.draftLineSub, { color: secondaryInk, fontSize: fs(11.5) }]}
                                numberOfLines={1}
                              >
                                {info.detail}
                              </Text>
                            )}
                          </View>
                        );
                      })}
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
                            size={15}
                            color={theme.error}
                            accessible={false}
                          />
                          <Text
                            style={[styles.itMiniBtnText, { color: theme.error, fontSize: fs(12.5) }]}
                            maxFontSizeMultiplier={1.15}
                          >
                            Dọn {draftCount} bản nháp
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </>
                  ) : (
                    <Text style={[styles.itPolicyText, { color: secondaryInk, fontSize: fs(12) }]}>
                      Hiện không có bản nháp tiếp nhận nào đang lưu tạm trên thiết bị này.
                    </Text>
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
                    color={secondaryInk}
                    accessible={false}
                  />
                  <Text
                    style={[styles.drillRowLabel, { color: theme.ink, fontSize: fs(13.5) }]}
                    maxFontSizeMultiplier={MOTION.maxFontScale}
                  >
                    Hỗ trợ IT
                  </Text>
                </View>
                <Ionicons
                  name={openDrawer === 'it' ? 'chevron-down' : 'chevron-forward'}
                  size={16}
                  color={secondaryInk}
                  accessible={false}
                />
              </Pressable>

              {openDrawer === 'it' && (
                <View style={[styles.itExpanded, { borderTopColor: theme.border }]}>
                  <Text style={[styles.itPolicyText, { color: secondaryInk, fontSize: fs(12) }]}>
                    Chế độ bảo mật 1 máy / 1 tài khoản — tự làm mới phiên trực tiếp với máy chủ và tự tắt {biometricLabel} khi đăng xuất hẳn.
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
                        size={15}
                        color={theme.interactiveAccent}
                        accessible={false}
                      />
                      <Text
                        style={[
                          styles.itMiniBtnText,
                          { color: theme.interactiveAccent, fontSize: fs(12.5) },
                        ]}
                        maxFontSizeMultiplier={1.15}
                      >
                        Sao chép mã hỗ trợ
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>

            {/* 6. Call Manager */}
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
                style={[
                  styles.supportBtnText,
                  { color: theme.interactiveAccent, fontSize: fs(13.5) },
                ]}
                maxFontSizeMultiplier={MOTION.maxFontScale}
              >
                Gọi quản lý
              </Text>
            </TouchableOpacity>

            {/* 7. Clearly Separated Sign Out Zone + Real Pending Work Checklist */}
            <View style={[styles.signOutSection, { borderTopColor: theme.border }]}>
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
                    setOpenDrawer(null);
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
                    style={[styles.signOutBtnText, { color: theme.error, fontSize: fs(14) }]}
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
                  {allPendingItems.length > 0 ? (
                    <>
                      <Text
                        style={[styles.signOutConfirmText, { color: theme.error, fontSize: fs(13.5) }]}
                        maxFontSizeMultiplier={MOTION.maxFontScale}
                      >
                        Còn {allPendingItems.length} mục chưa hoàn tất:
                      </Text>
                      <View style={styles.pendingListWrap}>
                        {visiblePending.map((item) => (
                          <View
                            key={item.id}
                            style={[
                              styles.pendingRow,
                              { backgroundColor: theme.surface, borderColor: theme.border },
                            ]}
                          >
                            <View
                              style={[
                                styles.pendingBadge,
                                {
                                  backgroundColor:
                                    item.kind === 'draft' ? theme.warningSoft : theme.soft,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.pendingBadgeText,
                                  {
                                    color:
                                      item.kind === 'draft'
                                        ? theme.warning
                                        : theme.interactiveAccent,
                                    fontSize: fs(10.5),
                                  },
                                ]}
                              >
                                {item.kind === 'draft' ? 'Nháp' : 'Đang mở'}
                              </Text>
                            </View>
                            <View style={styles.pendingRowMeta}>
                              <Text
                                style={[styles.pendingRowTitle, { color: theme.ink, fontSize: fs(12.5) }]}
                                numberOfLines={1}
                              >
                                {item.title}
                              </Text>
                              {!!item.detail && (
                                <Text
                                  style={[styles.pendingRowDetail, { color: secondaryInk, fontSize: fs(11.5) }]}
                                  numberOfLines={1}
                                >
                                  {item.detail}
                                </Text>
                              )}
                            </View>
                          </View>
                        ))}
                        {hiddenPendingCount > 0 && (
                          <Text
                            style={[styles.pendingMoreText, { color: theme.error, fontSize: fs(12) }]}
                          >
                            và {hiddenPendingCount} mục khác chưa hoàn tất.
                          </Text>
                        )}
                      </View>
                      <Text
                        style={[styles.signOutSubNote, { color: secondaryInk, fontSize: fs(11.5) }]}
                      >
                        {(() => {
                          const hasDrafts = allPendingItems.some((item) => item.kind === 'draft');
                          const hasTasks = allPendingItems.some((item) => item.kind === 'task');
                          const bioPrefix = isEnrolledForCurrent
                            ? `Đăng xuất sẽ tắt ${biometricShortLabel} trên máy này. `
                            : '';
                          if (hasDrafts && hasTasks) {
                            return `${bioPrefix}Bản nháp cục bộ vẫn giữ tạm 24 giờ và các mục đang mở vẫn thuộc tài khoản của bạn.`;
                          }
                          if (hasDrafts) {
                            return `${bioPrefix}Bản nháp cục bộ vẫn được giữ tạm 24 giờ trên máy này.`;
                          }
                          return `${bioPrefix}Các mục đang mở vẫn được giữ nguyên trạng thái cho tài khoản của bạn.`;
                        })()}
                      </Text>
                    </>
                  ) : (
                    <Text
                      style={[styles.signOutConfirmText, { color: theme.error, fontSize: fs(13) }]}
                      maxFontSizeMultiplier={MOTION.maxFontScale}
                    >
                      Đăng xuất khỏi {currentUsername}?
                      {isEnrolledForCurrent
                        ? ` Thao tác này sẽ tắt ${biometricShortLabel} trên máy này.`
                        : ''}
                    </Text>
                  )}

                  <View style={styles.signOutConfirmRow}>
                    <TouchableOpacity
                      accessibilityRole="button"
                      disabled={working}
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
                        style={[styles.signOutCancelText, { color: theme.ink, fontSize: fs(13.5) }]}
                        maxFontSizeMultiplier={1.15}
                      >
                        Hủy
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityRole="button"
                      disabled={working}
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
                          { color: theme.isDark ? '#1A0B0A' : COLORS.white, fontSize: fs(13.5) },
                        ]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.85}
                        maxFontSizeMultiplier={1.15}
                      >
                        {allPendingItems.length > 0 ? 'Để sau · Đăng xuất' : 'Đăng xuất ngay'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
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
  backdropCompact: {
    paddingHorizontal: 10,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '92%',
    borderRadius: RADIUS.modal,
    borderWidth: 1,
    paddingHorizontal: SPACING.md + 2,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.md + 2,
    overflow: 'hidden',
  },
  sheetCompact: {
    paddingHorizontal: SPACING.md - 2,
    paddingTop: SPACING.sm + 4,
    paddingBottom: SPACING.md,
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
    marginBottom: SPACING.sm + 2,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
    minWidth: 0,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  title: {
    flex: 1,
    fontFamily: FONTS.extraBold,
    fontSize: 18,
    lineHeight: 23,
  },
  headerQuickLockBtn: {
    minHeight: 44,
    paddingHorizontal: 11,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  headerQuickLockText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    gap: SPACING.sm,
    paddingBottom: 2,
  },
  staffBadgeCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  staffBadgeContent: {
    paddingHorizontal: SPACING.md - 2,
    paddingVertical: SPACING.sm + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 2,
  },
  staffBadgeAvatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  staffBadgeInitials: {
    fontFamily: FONTS.extraBold,
    fontSize: 14,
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
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
  },
  staffRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  staffLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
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
  accountDetailsCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  accountDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md - 2,
    paddingVertical: 9,
  },
  accountDetailLabel: {
    fontFamily: FONTS.medium,
    fontSize: 12,
  },
  accountDetailValue: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    flexShrink: 1,
    textAlign: 'right',
  },
  accountDemoNote: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
    paddingHorizontal: SPACING.md - 2,
    paddingVertical: 10,
  },
  syncStrip: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  syncDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    flexShrink: 0,
  },
  syncTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  syncText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
  },
  syncDetailText: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    lineHeight: 15,
  },
  cardBlock: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md - 2,
    paddingVertical: SPACING.sm + 2,
    gap: 6,
  },
  groupEyebrow: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
    letterSpacing: 0.65,
  },
  moodSwitchCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 1,
  },
  moodCaptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: SPACING.sm,
  },
  moodCaptionText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
  },
  moodCaptionActive: {
    fontFamily: FONTS.extraBold,
  },
  toneDivider: {
    height: 1,
    marginTop: 4,
    marginBottom: 2,
  },
  toneHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  toneSectionLabel: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
    letterSpacing: 0.65,
  },
  toneStatusHint: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    flexShrink: 1,
    textAlign: 'right',
  },
  toneResetBtn: {
    minHeight: 28,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  toneResetText: {
    fontFamily: FONTS.bold,
    fontSize: 11.5,
    textDecorationLine: 'underline',
  },
  toneRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 2,
  },
  tonePill: {
    flex: 1,
    minHeight: 62,
    borderRadius: RADIUS.md,
    paddingHorizontal: 5,
    paddingTop: 8,
    paddingBottom: 6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  toneSwatch: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  tonePillLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    textAlign: 'center',
  },
  tonePillLabelActive: {
    fontFamily: FONTS.bold,
  },
  toneDefaultTag: {
    fontFamily: FONTS.semibold,
    fontSize: 10.5,
    lineHeight: 13,
    textAlign: 'center',
  },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  bentoTile: {
    width: '48.2%',
    flexGrow: 1,
    minHeight: 56,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    justifyContent: 'space-between',
    gap: 2,
  },
  bentoTileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  bentoTileMeta: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  bentoTileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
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
    lineHeight: 16,
  },
  bentoSwitch: {
    width: 42,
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
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md - 2,
    paddingVertical: 10,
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
    paddingHorizontal: SPACING.md - 2,
    paddingVertical: 9,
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
    paddingHorizontal: SPACING.md - 2,
    paddingVertical: 10,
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
    fontFamily: FONTS.semibold,
    fontSize: 12.5,
  },
  rowHairline: {
    height: 1,
    marginHorizontal: SPACING.md - 2,
  },
  itExpanded: {
    borderTopWidth: 1,
    paddingHorizontal: SPACING.md - 2,
    paddingVertical: 10,
    gap: SPACING.sm,
  },
  itPolicyText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
  },
  draftLineItem: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 2,
  },
  draftLineTitle: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  draftLineSub: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
  },
  itActionRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  itMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  itMiniBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  supportBtn: {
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
  signOutSection: {
    marginTop: SPACING.sm + 4,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
  },
  signOutBtn: {
    minHeight: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: SPACING.md,
  },
  signOutBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
  },
  signOutConfirmBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md - 2,
    gap: SPACING.sm + 2,
  },
  signOutConfirmText: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    lineHeight: 19,
  },
  signOutSubNote: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    lineHeight: 16,
  },
  pendingListWrap: {
    gap: 6,
  },
  pendingRow: {
    borderRadius: RADIUS.sm + 2,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pendingBadge: {
    borderRadius: RADIUS.pill,
    paddingHorizontal: 7,
    paddingVertical: 3,
    flexShrink: 0,
  },
  pendingBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
  },
  pendingRowMeta: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  pendingRowTitle: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
  },
  pendingRowDetail: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
  },
  pendingMoreText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
  },
  signOutConfirmRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  signOutCancelBtn: {
    flex: 1,
    minHeight: 44,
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
    flex: 1.55,
    minHeight: 44,
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutProceedText: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
});
