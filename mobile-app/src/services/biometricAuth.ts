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
}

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
): Pick<BiometricCapability, 'label' | 'icon'> {
  if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
    return {
      label: Platform.OS === 'ios' ? 'Face ID' : 'Khuôn mặt',
      icon: 'scan-outline',
    };
  }
  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
    return {
      label: Platform.OS === 'ios' ? 'Touch ID' : 'Vân tay',
      icon: 'finger-print-outline',
    };
  }
  return {
    label: 'Sinh trắc học',
    icon: 'finger-print-outline',
  };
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

async function writeStoredEnrollment(enrollment: BiometricEnrollment): Promise<void> {
  if (Platform.OS === 'web' || typeof SecureStore.setItemAsync !== 'function') return;
  await SecureStore.setItemAsync(BIOMETRIC_ENROLLMENT_KEY, JSON.stringify(enrollment));
}

export const biometricAuth = {
  /**
   * Inspects hardware & OS enrollment for Face ID / Touch ID / Fingerprint.
   * Always returns `available: false` on Web or devices without enrolled biometrics.
   */
  async getCapability(): Promise<BiometricCapability> {
    if (Platform.OS === 'web') {
      return { available: false, label: 'Sinh trắc học', icon: 'finger-print-outline' };
    }
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      if (!hasHardware) {
        return { available: false, label: 'Sinh trắc học', icon: 'finger-print-outline' };
      }
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      if (!isEnrolled) {
        return { available: false, label: 'Sinh trắc học', icon: 'finger-print-outline' };
      }
      const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
      return { available: true, ...resolveBiometricDisplay(types) };
    } catch {
      return { available: false, label: 'Sinh trắc học', icon: 'finger-print-outline' };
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
   * Prompts biometric confirmation once, then binds biometric quick-unlock strictly
   * to the currently authenticated (role, userId, username) — never stores password.
   */
  async enrollCurrentAccount(params: {
    role: MobileStaffRole;
    username: string;
    userId: string;
    label?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    const capability = await biometricAuth.getCapability();
    if (!capability.available) {
      return { ok: false, error: 'Thiết bị chưa thiết lập Face ID hoặc vân tay.' };
    }
    const label = params.label ?? capability.label;
    try {
      const auth = await LocalAuthentication.authenticateAsync({
        promptMessage: `Xác nhận bật ${label} cho ${params.username}`,
        cancelLabel: 'Để sau',
        fallbackLabel: 'Dùng mật mã máy',
        disableDeviceFallback: false,
      });
      if (!auth.success) {
        return { ok: false };
      }
      await writeStoredEnrollment({
        role: params.role,
        username: params.username.trim(),
        userId: params.userId.trim().toLowerCase(),
        enrolledAt: new Date().toISOString(),
      });
      return { ok: true };
    } catch {
      return { ok: false, error: `Không thể kích hoạt ${label} lúc này.` };
    }
  },

  /**
   * Bank-grade biometric unlock:
   * 1. Verifies hardware Face ID / Touch ID / Fingerprint.
   * 2. Always forces a live Identity /refresh check bound strictly to the enrolled
   *    (role, userId) so revoked, locked, or role-changed accounts are blocked immediately.
   */
  async authenticateAndUnlock(
    enrollment: BiometricEnrollment & Pick<BiometricCapability, 'label'>,
  ): Promise<BiometricUnlockOutcome> {
    try {
      const auth = await LocalAuthentication.authenticateAsync({
        promptMessage: `Mở khóa ${enrollment.username} · ${roleDisplayNameVi(enrollment.role)}`,
        cancelLabel: 'Dùng mật khẩu',
        fallbackLabel: 'Dùng mật mã máy',
        disableDeviceFallback: false,
      });
      if (!auth.success) {
        if (auth.error === 'user_cancel' || auth.error === 'system_cancel' || auth.error === 'app_cancel') {
          return { ok: false, reason: 'cancelled' };
        }
        return {
          ok: false,
          reason: 'failed',
          message: `Xác thực ${enrollment.label} chưa thành công. Bạn có thể thử lại hoặc nhập mật khẩu.`,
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
