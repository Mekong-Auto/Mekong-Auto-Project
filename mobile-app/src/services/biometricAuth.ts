// src/services/biometricAuth.ts
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import {
  BIOMETRIC_ENROLLMENT_KEY,
  identitySession,
  type MobileStaffRole,
} from './axiosClient';

export interface BiometricEnrollment {
  role: MobileStaffRole;
  username: string;
  userId: string;
  enrolledAt: string;
}

export interface BiometricCapability {
  available: boolean;
  label: string;
  icon: 'scan-outline' | 'finger-print-outline';
  hasHardware: boolean;
  isEnrolledOnDevice: boolean;
  hasFingerprint: boolean;
  hasFace: boolean;
  androidFaceHint?: string;
}

export type BiometricEnrollResult =
  | { ok: true; profile: BiometricEnrollment & BiometricCapability }
  | { ok: false; cancelled?: boolean; error?: string };

export type BiometricUnlockOutcome =
  | { ok: true; role: MobileStaffRole }
  | { ok: false; reason: 'cancelled' }
  | { ok: false; reason: 'failed' | 'expired' | 'offline'; message: string };

const VALID_ROLES = new Set<MobileStaffRole>([
  'SERVICE_ADVISOR',
  'TECHNICIAN',
  'CAR_SALES_STAFF',
]);

export function roleDisplayNameVi(role: MobileStaffRole): string {
  if (role === 'SERVICE_ADVISOR') return 'Cố vấn dịch vụ';
  if (role === 'TECHNICIAN') return 'Kỹ thuật viên';
  return 'Tư vấn bán hàng';
}

function resolveBiometricDisplay(
  types: readonly LocalAuthentication.AuthenticationType[],
): Pick<BiometricCapability, 'label' | 'icon' | 'hasFingerprint' | 'hasFace' | 'androidFaceHint'> {
  const hasFace = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
  const hasFingerprint = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);

  if (Platform.OS === 'ios') {
    if (hasFace) {
      return { label: 'Face ID', icon: 'scan-outline', hasFingerprint, hasFace };
    }
    if (hasFingerprint) {
      return { label: 'Touch ID', icon: 'finger-print-outline', hasFingerprint, hasFace };
    }
    return { label: 'Sinh trắc học', icon: 'finger-print-outline', hasFingerprint, hasFace };
  }

  // Android: most phones only expose Fingerprint (Class 3 strong) to apps; 2D front-camera face unlock
  // is not exposed to BiometricPrompt by the OS. When both Fingerprint and Face exist, label both clearly.
  if (hasFingerprint && hasFace) {
    return {
      label: 'Vân tay / Khuôn mặt',
      icon: 'finger-print-outline',
      hasFingerprint,
      hasFace,
    };
  }
  if (hasFingerprint) {
    return {
      label: 'Vân tay',
      icon: 'finger-print-outline',
      hasFingerprint,
      hasFace,
      androidFaceHint:
        'Trên điện thoại Android không có cảm biến khuôn mặt 3D chuẩn bảo mật, hệ điều hành chỉ cấp quyền mở khóa bằng Vân tay (Face ID tự động hiển thị trên iPhone).',
    };
  }
  if (hasFace) {
    return {
      label: 'Khuôn mặt',
      icon: 'scan-outline',
      hasFingerprint,
      hasFace,
    };
  }
  return {
    label: 'Sinh trắc học',
    icon: 'finger-print-outline',
    hasFingerprint,
    hasFace,
  };
}

function buildAuthOptions(params: {
  promptMessage: string;
  promptSubtitle?: string;
  promptDescription?: string;
  cancelLabel: string;
}): LocalAuthentication.LocalAuthenticationOptions {
  if (Platform.OS === 'android') {
    return {
      promptMessage: params.promptMessage,
      promptSubtitle: params.promptSubtitle,
      promptDescription: params.promptDescription,
      cancelLabel: params.cancelLabel,
      disableDeviceFallback: false,
      // Allow Class 3 (Fingerprint / 3D Face) + Class 2 (Face Unlock where OEM exposes it)
      // and skip the redundant Android "Confirm" tap for snappy instant unlock.
      biometricsSecurityLevel: 'weak',
      requireConfirmation: false,
    };
  }
  return {
    promptMessage: params.promptMessage,
    cancelLabel: params.cancelLabel,
    fallbackLabel: 'Dùng mật mã máy',
    disableDeviceFallback: false,
  };
}

function isCancelError(error?: string): boolean {
  return error === 'user_cancel' || error === 'system_cancel' || error === 'app_cancel';
}

function describeLocalAuthFailure(error: string | undefined, label: string): string {
  if (error === 'lockout') {
    return `${label} đang tạm khóa do thử sai quá nhiều lần. Vui lòng mở khóa thiết bị bằng mật mã rồi thử lại.`;
  }
  if (error === 'not_enrolled' || error === 'passcode_not_set') {
    return `Thiết bị chưa cài đặt ${label} hoặc mật mã khóa màn hình trong Cài đặt hệ thống.`;
  }
  if (error === 'timeout') {
    return `Hết thời gian chờ quét ${label}. Vui lòng chạm lại để thử.`;
  }
  return `Xác thực ${label} chưa thành công. Bạn có thể thử lại hoặc nhập mật khẩu.`;
}

/**
 * On Android (especially Xiaomi/MIUI), React Native <Modal> renders in a separate Dialog window.
 * Waiting briefly after a Modal closes prevents Android BiometricPrompt from canceling immediately.
 */
async function waitForAndroidModalDetach(delayMs = 280): Promise<void> {
  if (Platform.OS !== 'android' || delayMs <= 0) return;
  await new Promise((resolve) => setTimeout(resolve, delayMs));
}

async function readStoredEnrollment(): Promise<BiometricEnrollment | null> {
  if (Platform.OS === 'web' || typeof SecureStore.getItemAsync !== 'function') return null;
  try {
    const raw = await SecureStore.getItemAsync(BIOMETRIC_ENROLLMENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BiometricEnrollment>;
    if (
      !parsed ||
      !VALID_ROLES.has(parsed.role as MobileStaffRole) ||
      typeof parsed.username !== 'string' ||
      !parsed.username.trim() ||
      typeof parsed.userId !== 'string' ||
      !parsed.userId.trim()
    ) {
      return null;
    }
    return {
      role: parsed.role as MobileStaffRole,
      username: parsed.username.trim(),
      userId: parsed.userId.trim().toLowerCase(),
      enrolledAt: typeof parsed.enrolledAt === 'string' ? parsed.enrolledAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

async function writeStoredEnrollment(enrollment: BiometricEnrollment): Promise<boolean> {
  if (Platform.OS === 'web' || typeof SecureStore.setItemAsync !== 'function') return false;
  try {
    await SecureStore.setItemAsync(BIOMETRIC_ENROLLMENT_KEY, JSON.stringify(enrollment));
    const verified = await readStoredEnrollment();
    return Boolean(
      verified &&
        verified.role === enrollment.role &&
        verified.userId === enrollment.userId,
    );
  } catch {
    return false;
  }
}

const UNAVAILABLE_CAPABILITY: BiometricCapability = {
  available: false,
  label: 'Sinh trắc học',
  icon: 'finger-print-outline',
  hasHardware: false,
  isEnrolledOnDevice: false,
  hasFingerprint: false,
  hasFace: false,
};

export const biometricAuth = {
  /**
   * Inspects hardware & OS enrollment for Face ID / Touch ID / Android Fingerprint / Face.
   * Always returns `available: false` on Web or devices without enrolled biometrics.
   */
  async getCapability(): Promise<BiometricCapability> {
    if (Platform.OS === 'web') {
      return UNAVAILABLE_CAPABILITY;
    }
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      if (!hasHardware) {
        return UNAVAILABLE_CAPABILITY;
      }
      const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
      const display = resolveBiometricDisplay(types);
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      if (!isEnrolled) {
        return {
          available: false,
          ...display,
          hasHardware: true,
          isEnrolledOnDevice: false,
        };
      }
      return {
        available: true,
        ...display,
        hasHardware: true,
        isEnrolledOnDevice: true,
      };
    } catch {
      return UNAVAILABLE_CAPABILITY;
    }
  },

  /**
   * Returns the active biometric profile ONLY when BOTH the enrollment metadata
   * AND a matching encrypted shift session (role + userId) exist in SecureStore.
   */
  async getEnrolledProfile(): Promise<(BiometricEnrollment & BiometricCapability) | null> {
    const [capability, enrollment] = await Promise.all([
      biometricAuth.getCapability(),
      readStoredEnrollment(),
    ]);
    if (!capability.available || !enrollment) return null;
    const hasToken = await identitySession.hasPersistedSession(enrollment.role, enrollment.userId);
    if (!hasToken) {
      await biometricAuth.clearEnrollment();
      return null;
    }
    return { ...enrollment, ...capability };
  },

  /**
   * Checks whether the current active dashboard session is enrolled for Quick Lock.
   */
  async isEnrolledForRole(role: MobileStaffRole): Promise<boolean> {
    const userId = identitySession.userId(role);
    if (!userId) return false;
    const profile = await biometricAuth.getEnrolledProfile();
    return Boolean(profile && profile.role === role && profile.userId === userId);
  },

  /**
   * Returns device biometric capability if enrollment should be offered after password sign-in
   * (skipped on Web, devices without biometrics, or when already enrolled for this exact user+role).
   */
  async canOfferEnrollment(role: MobileStaffRole, userId: string): Promise<BiometricCapability | null> {
    const capability = await biometricAuth.getCapability();
    if (!capability.available) return null;
    const existing = await readStoredEnrollment();
    if (
      existing &&
      existing.role === role &&
      existing.userId === userId.trim().toLowerCase() &&
      (await identitySession.hasPersistedSession(role, userId))
    ) {
      return null;
    }
    return capability;
  },

  /**
   * Prompts biometric confirmation once, verifies compact SecureStore session persistence,
   * then binds biometric quick-unlock strictly to (role, userId, username) — never stores password.
   */
  async enrollCurrentAccount(params: {
    role: MobileStaffRole;
    username: string;
    userId: string;
    label?: string;
    afterModalClose?: boolean;
  }): Promise<BiometricEnrollResult> {
    const capability = await biometricAuth.getCapability();
    if (!capability.available) {
      return {
        ok: false,
        error: capability.hasHardware
          ? `Bạn chưa thiết lập ${capability.label} trong Cài đặt điện thoại.`
          : 'Thiết bị chưa hỗ trợ Face ID hoặc cảm biến vân tay.',
      };
    }

    const persistedOk = await identitySession.ensurePersistedSession(params.role);
    if (!persistedOk) {
      return {
        ok: false,
        error: 'Không thể lưu phiên mã hóa an toàn trên thiết bị này. Vui lòng thử đăng nhập lại.',
      };
    }

    const label = params.label ?? capability.label;
    if (params.afterModalClose) {
      await waitForAndroidModalDetach();
    }

    try {
      const auth = await LocalAuthentication.authenticateAsync(
        buildAuthOptions({
          promptMessage: `Bật mở khóa nhanh (${label})`,
          promptSubtitle: `${params.username.trim()} · ${roleDisplayNameVi(params.role)}`,
          promptDescription: `Xác nhận ${label} để mở lại phiên làm việc mà không cần nhập mật khẩu.`,
          cancelLabel: 'Để sau',
        }),
      );
      if (!auth.success) {
        if (isCancelError(auth.error)) {
          return { ok: false, cancelled: true };
        }
        return { ok: false, error: describeLocalAuthFailure(auth.error, label) };
      }

      const enrollment: BiometricEnrollment = {
        role: params.role,
        username: params.username.trim(),
        userId: params.userId.trim().toLowerCase(),
        enrolledAt: new Date().toISOString(),
      };
      const wrote = await writeStoredEnrollment(enrollment);
      if (!wrote) {
        return {
          ok: false,
          error: `Đã quét ${label} nhưng thiết bị từ chối lưu khóa bảo mật SecureStore. Vui lòng thử lại.`,
        };
      }
      return { ok: true, profile: { ...enrollment, ...capability } };
    } catch {
      return { ok: false, error: `Không thể kích hoạt ${label} lúc này. Vui lòng thử lại.` };
    }
  },

  /**
   * Bank-grade biometric unlock:
   * 1. Verifies hardware Face ID / Touch ID / Android Fingerprint / Face.
   * 2. Always forces a live Identity /refresh check bound strictly to the enrolled
   *    (role, userId) so revoked, locked, or role-changed accounts are blocked immediately.
   */
  async authenticateAndUnlock(
    enrollment: BiometricEnrollment & Pick<BiometricCapability, 'label'>,
  ): Promise<BiometricUnlockOutcome> {
    try {
      const auth = await LocalAuthentication.authenticateAsync(
        buildAuthOptions({
          promptMessage: `Mở khóa bằng ${enrollment.label}`,
          promptSubtitle: `${enrollment.username} · ${roleDisplayNameVi(enrollment.role)}`,
          promptDescription: 'Xác thực sinh trắc học để tiếp tục ca làm việc Mekong Auto 3S.',
          cancelLabel: 'Dùng mật khẩu',
        }),
      );
      if (!auth.success) {
        if (isCancelError(auth.error)) {
          return { ok: false, reason: 'cancelled' };
        }
        return {
          ok: false,
          reason: 'failed',
          message: describeLocalAuthFailure(auth.error, enrollment.label),
        };
      }

      const restored = await identitySession.restoreSessionWithStatus([enrollment.role], {
        forceRefresh: true,
        expectedUserId: enrollment.userId,
      });
      if (restored.status === 'restored') {
        return { ok: true, role: restored.role };
      }
      if (restored.status === 'offline') {
        return { ok: false, reason: 'offline', message: restored.message };
      }
      await biometricAuth.clearEnrollment();
      return {
        ok: false,
        reason: 'expired',
        message: `Phiên ${enrollment.label} đã hết hạn hoặc bị thu hồi trên hệ thống. Vui lòng đăng nhập lại bằng mật khẩu.`,
      };
    } catch {
      return {
        ok: false,
        reason: 'failed',
        message: `Không thể thực hiện xác thực ${enrollment.label}. Vui lòng đăng nhập bằng mật khẩu.`,
      };
    }
  },

  async clearEnrollment(): Promise<void> {
    if (Platform.OS === 'web' || typeof SecureStore.deleteItemAsync !== 'function') return;
    try {
      await SecureStore.deleteItemAsync(BIOMETRIC_ENROLLMENT_KEY);
    } catch {
      // Ignore cleanup errors.
    }
  },

  /**
   * Completely disables biometric quick-unlock and revokes/clears stored tokens.
   */
  async disableAndClear(): Promise<void> {
    await biometricAuth.clearEnrollment();
    await identitySession.signOut();
  },
};
