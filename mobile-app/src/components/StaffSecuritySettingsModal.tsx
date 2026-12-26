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
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { identitySession, type MobileStaffRole } from '../services/axiosClient';
import {
  biometricAuth,
  roleDisplayNameVi,
  type BiometricCapability,
  type BiometricEnrollment,
} from '../services/biometricAuth';
import { useRoleTheme } from '../theme/RoleThemeContext';
import { COLORS, FONTS, HIT_SLOP, MOTION, RADIUS, SHADOWS, SPACING } from '../theme/tokens';
import { hapticError, hapticSelection, hapticSuccess } from '../utils/haptics';
import { staffInitials } from '../utils/staffQuickActions';
import { useToast } from './LiquidToast';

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
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [prevVisible, setPrevVisible] = useState(visible);
  const [working, setWorking] = useState(false);
  const [hiddenForAndroidPrompt, setHiddenForAndroidPrompt] = useState(false);
  const [capability, setCapability] = useState<BiometricCapability | null>(null);
  const [enrolledProfile, setEnrolledProfile] = useState<
    (BiometricEnrollment & BiometricCapability) | null
  >(null);
  const [feedback, setFeedback] = useState<FeedbackNotice | null>(null);

  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setLoading(true);
      setFeedback(null);
      setHiddenForAndroidPrompt(false);
    } else {
      setLoading(false);
      setFeedback(null);
      setHiddenForAndroidPrompt(false);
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
  const biometricLabel = enrolledProfile?.label ?? capability?.label ?? 'Sinh trắc học';
  const biometricIcon = enrolledProfile?.icon ?? capability?.icon ?? 'finger-print-outline';

  const handleEnableBiometric = async () => {
    if (working || !identityMode || !currentUserId) return;
    setFeedback(null);
    setWorking(true);
    // On Android (especially Xiaomi/MIUI), RN <Modal> occupies a separate Dialog window above
    // FragmentActivity; hiding it briefly guarantees BiometricPrompt renders on top without canceling.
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
          text: `Đã bật mở khóa nhanh bằng ${res.profile.label} cho ${res.profile.username}. Khi rời máy, chọn "Khóa nhanh" để mở lại bằng 1 chạm.`,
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
        text: `Đã tắt ${biometricLabel} trên thiết bị này. Ca làm việc hiện tại của bạn vẫn tiếp tục bình thường.`,
      });
    } finally {
      setWorking(false);
    }
  };

  const canToggleBiometric = Boolean(
    identityMode && currentUserId && capability?.available && Platform.OS !== 'web',
  );

  const unavailableReason =
    Platform.OS === 'web'
      ? 'Mở khóa nhanh bằng Face ID / Vân tay chỉ hỗ trợ trên ứng dụng điện thoại (iOS / Android).'
      : !identityMode
      ? 'Chế độ Demo ngoại tuyến không kết nối máy chủ Identity nên không bật xác thực sinh trắc học.'
      : !currentUserId
      ? 'Không tìm thấy mã phiên Identity hợp lệ. Vui lòng đăng nhập lại bằng mật khẩu.'
      : capability && !capability.hasHardware
      ? 'Thiết bị này không có cảm biến vân tay hoặc Face ID.'
      : capability && !capability.isEnrolledOnDevice
      ? `Thiết bị chưa cài đặt ${capability.label}. Vào Cài đặt điện thoại → Bảo mật để thêm trước rồi quay lại bật tại đây.`
      : null;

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
      <View style={styles.backdrop}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (!working) onClose();
          }}
        />

        <View
          accessibilityViewIsModal
          style={[styles.sheet, SHADOWS.modal, { borderColor: theme.line }]}
        >
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.headerIcon,
                  { backgroundColor: theme.soft, borderColor: theme.border },
                ]}
              >
                <Ionicons
                  name="shield-checkmark-outline"
                  size={20}
                  color={theme.primary}
                  accessible={false}
                />
              </View>
              <View style={styles.headerTextWrap}>
                <Text
                  accessibilityRole="header"
                  style={[styles.title, { color: theme.ink }]}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  Cài đặt bảo mật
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
              accessibilityLabel="Đóng cài đặt bảo mật"
              hitSlop={HIT_SLOP}
              disabled={working}
              style={[styles.closeBtn, { backgroundColor: theme.mist, borderColor: theme.line }]}
              onPress={onClose}
            >
              <Ionicons name="close" size={18} color={theme.ink} accessible={false} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.bodyScroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* #14 Digital Staff Badge */}
            <View style={styles.staffBadgeCard}>
              <Svg
                pointerEvents="none"
                width="100%"
                height="100%"
                viewBox="0 0 320 104"
                preserveAspectRatio="none"
                style={StyleSheet.absoluteFill}
              >
                <Defs>
                  <LinearGradient id={`staffBadgeGrad-${theme.key}`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <Stop offset="0%" stopColor={theme.primaryDark} />
                    <Stop offset="65%" stopColor={theme.primary} />
                    <Stop offset="100%" stopColor={theme.accentDeep} />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="320" height="104" fill={`url(#staffBadgeGrad-${theme.key})`} />
              </Svg>
              <View style={styles.staffBadgeAvatar}>
                <Text style={styles.staffBadgeInitials} maxFontSizeMultiplier={1.15}>
                  {staffInitials(currentUsername)}
                </Text>
              </View>
              <View style={styles.staffBadgeMeta}>
                <Text
                  style={styles.staffBadgeName}
                  numberOfLines={1}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  {currentUsername}
                </Text>
                <Text
                  style={styles.staffBadgeRole}
                  numberOfLines={1}
                  maxFontSizeMultiplier={MOTION.maxFontScale}
                >
                  {roleDisplayNameVi(role)} · Mekong Auto 3S
                </Text>
                <View style={styles.staffBadgeStatusRow}>
                  <View style={styles.staffConnPill}>
                    <View
                      style={[
                        styles.staffConnDot,
                        { backgroundColor: identityMode ? '#6EE7B7' : '#FCD34D' },
                      ]}
                    />
                    <Text style={styles.staffConnText} maxFontSizeMultiplier={1.15}>
                      {identityMode ? 'Kết nối hệ thống Live' : 'Chế độ dữ liệu mẫu'}
                    </Text>
                  </View>
                  {isEnrolledForCurrent && (
                    <View style={styles.staffConnPill}>
                      <Ionicons name={biometricIcon} size={12} color={COLORS.white} accessible={false} />
                      <Text style={styles.staffConnText} maxFontSizeMultiplier={1.15}>
                        Đã bật
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            </View>

            {/* Card 1: Biometric Quick Unlock */}
            <View style={[styles.sectionCard, { backgroundColor: theme.mist, borderColor: theme.line }]}>
              <View style={styles.biometricTopRow}>
                <View
                  style={[
                    styles.biometricBadgeIcon,
                    {
                      backgroundColor: isEnrolledForCurrent ? COLORS.successSoft : COLORS.white,
                      borderColor: isEnrolledForCurrent ? COLORS.successBg : theme.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={biometricIcon}
                    size={22}
                    color={isEnrolledForCurrent ? COLORS.successStrong : theme.primaryDark}
                    accessible={false}
                  />
                </View>
                <View style={styles.biometricInfo}>
                  <View style={styles.biometricTitleLine}>
                    <Text
                      style={[styles.sectionTitle, { color: theme.ink }]}
                      maxFontSizeMultiplier={MOTION.maxFontScale}
                    >
                      Mở khóa bằng {biometricLabel}
                    </Text>
                    {!loading && (
                      <View
                        style={[
                          styles.statusPill,
                          isEnrolledForCurrent ? styles.statusPillOn : styles.statusPillOff,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            isEnrolledForCurrent ? styles.statusPillTextOn : styles.statusPillTextOff,
                          ]}
                          maxFontSizeMultiplier={MOTION.maxFontScale}
                        >
                          {isEnrolledForCurrent ? 'Đang bật' : 'Chưa bật'}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.sectionDesc, { color: theme.muted }]}>
                    Mở lại đúng tài khoản {currentUsername} ({roleDisplayNameVi(role)}) bằng 1 chạm mà không lưu mật khẩu lên máy.
                  </Text>
                </View>
              </View>

              {loading ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color={theme.primary} />
                  <Text style={[styles.loadingText, { color: theme.muted }]}>
                    Đang kiểm tra cảm biến sinh trắc học…
                  </Text>
                </View>
              ) : canToggleBiometric ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={working}
                  activeOpacity={0.82}
                  style={[
                    styles.primaryToggleBtn,
                    isEnrolledForCurrent
                      ? styles.disableToggleBtn
                      : { backgroundColor: theme.primary, borderColor: theme.primary },
                    working && styles.dimmed,
                  ]}
                  onPress={() => {
                    if (isEnrolledForCurrent) {
                      void handleDisableBiometric();
                    } else {
                      void handleEnableBiometric();
                    }
                  }}
                >
                  {working ? (
                    <ActivityIndicator
                      size="small"
                      color={isEnrolledForCurrent ? COLORS.error : COLORS.white}
                    />
                  ) : (
                    <Ionicons
                      name={isEnrolledForCurrent ? 'close-circle-outline' : biometricIcon}
                      size={18}
                      color={isEnrolledForCurrent ? COLORS.error : COLORS.white}
                      accessible={false}
                    />
                  )}
                  <Text
                    style={[
                      styles.primaryToggleText,
                      isEnrolledForCurrent && { color: COLORS.error },
                    ]}
                    maxFontSizeMultiplier={MOTION.maxFontScale}
                  >
                    {isEnrolledForCurrent ? `Tắt ${biometricLabel}` : `Bật ${biometricLabel} ngay`}
                  </Text>
                </TouchableOpacity>
              ) : (
                !!unavailableReason && (
                  <View style={styles.unavailableBox}>
                    <Ionicons name="information-circle-outline" size={16} color={COLORS.warning} accessible={false} />
                    <Text style={styles.unavailableText}>{unavailableReason}</Text>
                  </View>
                )
              )}

              {!!capability?.androidFaceHint && (
                <View style={styles.hintBox}>
                  <Ionicons name="phone-portrait-outline" size={15} color={theme.primaryDark} accessible={false} />
                  <Text style={[styles.hintText, { color: theme.muted }]}>
                    {capability.androidFaceHint}
                  </Text>
                </View>
              )}

              {feedback && (
                <View
                  style={[
                    styles.feedbackBox,
                    feedback.tone === 'success'
                      ? styles.feedbackSuccess
                      : feedback.tone === 'error'
                      ? styles.feedbackError
                      : styles.feedbackInfo,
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
                        ? COLORS.successStrong
                        : feedback.tone === 'error'
                        ? COLORS.error
                        : theme.primaryDark
                    }
                    accessible={false}
                  />
                  <Text
                    style={[
                      styles.feedbackText,
                      {
                        color:
                          feedback.tone === 'success'
                            ? COLORS.successStrong
                            : feedback.tone === 'error'
                            ? COLORS.error
                            : theme.ink,
                      },
                    ]}
                  >
                    {feedback.text}
                  </Text>
                </View>
              )}
            </View>

            {/* Card 2: RBAC Policy Note */}
            <View style={[styles.policyRow, { borderColor: theme.line }]}>
              <Ionicons name="lock-closed-outline" size={15} color={theme.muted} accessible={false} />
              <Text style={[styles.policyText, { color: theme.muted }]}>
                Chuẩn RBAC 1 máy / 1 tài khoản: mỗi lần mở khóa đều xoay vòng phiên trực tiếp với Identity Server. Đổi tài khoản hoặc bấm Đăng xuất hẳn sẽ tự động gỡ {biometricLabel}.
              </Text>
            </View>

            {/* Session Actions */}
            <View style={styles.actionsBlock}>
              {isEnrolledForCurrent && (
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={working}
                  activeOpacity={0.82}
                  style={[
                    styles.sessionActionBtn,
                    { backgroundColor: theme.soft, borderColor: theme.border },
                  ]}
                  onPress={() => {
                    hapticSelection();
                    onClose();
                    onQuickLock();
                  }}
                >
                  <Ionicons name={biometricIcon} size={18} color={theme.primaryDark} accessible={false} />
                  <View style={styles.sessionActionCopy}>
                    <Text
                      style={[styles.sessionActionTitle, { color: theme.primaryDark }]}
                      maxFontSizeMultiplier={MOTION.maxFontScale}
                    >
                      Khóa nhanh ca làm việc ({biometricLabel})
                    </Text>
                    <Text style={[styles.sessionActionSub, { color: theme.muted }]}>
                      Về màn Đăng nhập và giữ {biometricLabel} để mở lại ngay
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={theme.primaryDark} accessible={false} />
                </TouchableOpacity>
              )}

              <TouchableOpacity
                accessibilityRole="button"
                disabled={working}
                activeOpacity={0.82}
                style={[styles.sessionActionBtn, styles.signOutActionBtn]}
                onPress={() => {
                  hapticSelection();
                  onClose();
                  void onSignOut();
                }}
              >
                <Ionicons name="log-out-outline" size={18} color={COLORS.error} accessible={false} />
                <View style={styles.sessionActionCopy}>
                  <Text
                    style={[styles.sessionActionTitle, { color: COLORS.error }]}
                    maxFontSizeMultiplier={MOTION.maxFontScale}
                  >
                    Đăng xuất hẳn khỏi thiết bị
                  </Text>
                  <Text style={styles.signOutSub}>
                    Thu hồi phiên trên máy chủ và tắt {biometricLabel} trên máy này
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={COLORS.error} accessible={false} />
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.backdrop,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
  },
  sheet: {
    width: '100%',
    maxWidth: 446,
    maxHeight: '86%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.modal,
    borderWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.lg,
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
    width: 40,
    height: 40,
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
    lineHeight: 23,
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
  staffBadgeCard: {
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    padding: SPACING.md,
    marginBottom: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  staffBadgeAvatar: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.36)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  staffBadgeInitials: {
    fontFamily: FONTS.extraBold,
    fontSize: 16,
    color: COLORS.white,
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
    color: COLORS.white,
  },
  staffBadgeRole: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.88)',
  },
  staffBadgeStatusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  staffConnPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  staffConnDot: {
    width: 7,
    height: 7,
    borderRadius: RADIUS.pill,
  },
  staffConnText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: COLORS.white,
  },
  sectionCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  biometricTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  biometricBadgeIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  biometricInfo: {
    flex: 1,
  },
  biometricTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  sectionTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14.5,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  statusPillOn: {
    backgroundColor: COLORS.successSoft,
  },
  statusPillOff: {
    backgroundColor: COLORS.mist2,
  },
  statusPillText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
  },
  statusPillTextOn: {
    color: COLORS.successStrong,
  },
  statusPillTextOff: {
    color: COLORS.muted,
  },
  sectionDesc: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 4,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  loadingText: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
  },
  primaryToggleBtn: {
    minHeight: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    marginTop: 2,
  },
  disableToggleBtn: {
    backgroundColor: COLORS.errorSoft,
    borderColor: COLORS.errorBg,
  },
  primaryToggleText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: COLORS.white,
  },
  dimmed: {
    opacity: 0.65,
  },
  unavailableBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.warningSoft,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
  },
  unavailableText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    color: COLORS.warning,
    lineHeight: 18,
  },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
  },
  hintText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
  },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
  },
  feedbackSuccess: {
    backgroundColor: COLORS.successSoft,
  },
  feedbackError: {
    backgroundColor: COLORS.errorSoft,
  },
  feedbackInfo: {
    backgroundColor: COLORS.white,
  },
  feedbackText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12.5,
    lineHeight: 18,
  },
  policyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  policyText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 17,
  },
  actionsBlock: {
    marginTop: SPACING.md,
    gap: SPACING.sm,
  },
  sessionActionBtn: {
    minHeight: 54,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  signOutActionBtn: {
    backgroundColor: COLORS.errorSoft,
    borderColor: COLORS.errorBg,
  },
  sessionActionCopy: {
    flex: 1,
  },
  sessionActionTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
  },
  sessionActionSub: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    marginTop: 2,
  },
  signOutSub: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.error,
    marginTop: 2,
  },
});
