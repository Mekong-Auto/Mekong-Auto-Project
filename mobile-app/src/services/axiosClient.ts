// src/services/axiosClient.ts
import {
  create,
  isAxiosError,
  type AxiosError,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from 'axios';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Công tắc toàn cục chuyển đổi giữa dữ liệu giả lập (Mock) và API thật của Backend.
 * Đọc từ biến môi trường EXPO_PUBLIC_USE_MOCK_API (mặc định là true khi chưa có .env).
 */
export const USE_MOCK_API: boolean =
  (process.env.EXPO_PUBLIC_USE_MOCK_API ?? 'true').toLowerCase() !== 'false';

const explicitIdentityWorkshop =
  process.env.EXPO_PUBLIC_USE_IDENTITY_WORKSHOP?.trim().toLowerCase();

/**
 * Tự động bật xác thực Bearer JWT cho Workshop khi app chạy chế độ live (EXPO_PUBLIC_USE_MOCK_API=false),
 * tránh gửi Basic Auth lên API Gateway (ENV-MOB-01) hoặc rơi về Demo ở bản build release.
 * Vẫn cho phép ghi đè tường minh bằng EXPO_PUBLIC_USE_IDENTITY_WORKSHOP=true|false.
 */
export const USE_IDENTITY_WORKSHOP: boolean =
  explicitIdentityWorkshop === 'true'
    ? true
    : explicitIdentityWorkshop === 'false'
      ? false
      : !USE_MOCK_API;

export const API_BASE_URL: string =
  process.env.EXPO_PUBLIC_API_BASE_URL?.trim() || 'http://10.0.2.2:8080/api/v1';

/**
 * Định tuyến chuẩn theo 6 Microservice Database của Mekong Auto 3S:
 * 1. mekong_identity (Auth & RBAC)
 * 2. mekong_sales (CRM, Leads, Test Drive, Quotations) - SV02
 * 3. mekong_vehicle (Vehicle Inventory, VIN Hold, PDI) - SV03
 * 4. mekong_workshop (Customer Vehicles, Job Cards, 25 Bays, Tasks) - SV04
 * 5. mekong_parts (Spare Parts, Inventory) - SV05
 * 6. mekong_finance (Invoices, Transactions, Warranty & Recalls) - SV04
 */
export type MicroserviceName =
  | 'identity'
  | 'sales'
  | 'vehicle'
  | 'workshop'
  | 'parts'
  | 'finance';

export const SERVICE_BASE_URLS: Record<MicroserviceName, string> = {
  identity: process.env.EXPO_PUBLIC_IDENTITY_SERVICE_URL?.trim() || API_BASE_URL,
  sales: process.env.EXPO_PUBLIC_SALES_SERVICE_URL?.trim() || API_BASE_URL,
  vehicle: process.env.EXPO_PUBLIC_VEHICLE_SERVICE_URL?.trim() || API_BASE_URL,
  workshop: process.env.EXPO_PUBLIC_WORKSHOP_SERVICE_URL?.trim() || API_BASE_URL,
  parts: process.env.EXPO_PUBLIC_PARTS_SERVICE_URL?.trim() || API_BASE_URL,
  finance: process.env.EXPO_PUBLIC_FINANCE_SERVICE_URL?.trim() || API_BASE_URL,
};

/**
 * Helper ghép đường dẫn endpoint theo từng Microservice (hỗ trợ cả API Gateway lẫn port rời)
 */
export const resolveServiceUrl = (
  service: MicroserviceName,
  path: string
): string => {
  const base = SERVICE_BASE_URLS[service].replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${cleanPath}`;
};

// ============================================================================
// QUẢN LÝ LƯU TRỮ TOKEN BẢO MẬT (expo-secure-store + fallback bộ nhớ cho Web)
// ============================================================================
const ACCESS_TOKEN_KEY = 'mekong_auto_3s_jwt_token';
const USER_ROLE_KEY = 'mekong_auto_3s_user_role';
const STAFF_SESSION_KEY = 'mekong_auto_3s_staff_session_v1';
export const BIOMETRIC_ENROLLMENT_KEY = 'mekong_auto_3s_biometric_enrollment_v1';
let memoryTokenFallback: string | null = null;
let memoryRoleFallback: string | null = null;

export const tokenStorage = {
  async getToken(): Promise<string | null> {
    try {
      if (Platform.OS === 'web') return memoryTokenFallback;
      return await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
    } catch {
      return memoryTokenFallback;
    }
  },

  async setToken(token: string): Promise<void> {
    memoryTokenFallback = token;
    try {
      if (Platform.OS !== 'web') {
        await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, token);
      }
    } catch {
      // Giữ trong memoryTokenFallback nếu thiết bị không hỗ trợ SecureStore
    }
  },

  async setRole(roleCode: string): Promise<void> {
    memoryRoleFallback = roleCode;
    try {
      if (Platform.OS !== 'web') {
        await SecureStore.setItemAsync(USER_ROLE_KEY, roleCode);
      }
    } catch {
      // Bỏ qua lỗi lưu trữ phụ
    }
  },

  async getRole(): Promise<string | null> {
    try {
      if (Platform.OS === 'web') return memoryRoleFallback;
      return await SecureStore.getItemAsync(USER_ROLE_KEY);
    } catch {
      return memoryRoleFallback;
    }
  },

  async clearAuth(): Promise<void> {
    memoryTokenFallback = null;
    memoryRoleFallback = null;
    try {
      if (Platform.OS !== 'web') {
        await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
        await SecureStore.deleteItemAsync(USER_ROLE_KEY);
      }
    } catch {
      // Bỏ qua nếu key chưa tồn tại
    }
  },
};

// ============================================================================
// CẦU NỐI THÔNG BÁO LỖI 401 / MẤT MẠNG VỚI LUXURY MODAL Ở ROOT LAYOUT
// ============================================================================
export interface AuthSessionCallbacks {
  onUnauthorized: (message: string) => void;
  onNetworkError?: (message: string) => void;
}

let sessionCallbacks: AuthSessionCallbacks | null = null;
let isHandling401 = false;

// ============================================================================
// TRẠNG THÁI MẤT MẠNG TOÀN CỤC (Tự ẩn ngay khi bất kỳ request nào thành công)
// ============================================================================
export interface NetworkSyncSnapshot {
  issue: string | null;
  lastSyncedAt: number | null;
}

let currentNetworkIssue: string | null = null;
let lastNetworkSyncedAt: number | null = null;
let networkSyncSnapshot: NetworkSyncSnapshot = { issue: null, lastSyncedAt: null };
const networkListeners = new Set<() => void>();

function notifyNetworkListeners() {
  networkSyncSnapshot = {
    issue: currentNetworkIssue,
    lastSyncedAt: lastNetworkSyncedAt,
  };
  networkListeners.forEach((listener) => listener());
}

export function reportNetworkError(message: string): void {
  const clean = message.trim() || 'Kiểm tra Wi-Fi/4G rồi kéo xuống để thử lại.';
  if (currentNetworkIssue === clean) return;
  currentNetworkIssue = clean;
  notifyNetworkListeners();
}

export function reportNetworkSuccess(): void {
  const now = Date.now();
  const hadIssue = currentNetworkIssue !== null;
  const shouldRefreshStamp = lastNetworkSyncedAt === null || now - lastNetworkSyncedAt >= 1000;
  currentNetworkIssue = null;
  lastNetworkSyncedAt = now;
  if (!hadIssue && !shouldRefreshStamp) return;
  notifyNetworkListeners();
}

export function clearNetworkBanner(): void {
  reportNetworkSuccess();
}

export function getNetworkIssueSnapshot(): string | null {
  return currentNetworkIssue;
}

export function getNetworkSyncSnapshot(): NetworkSyncSnapshot {
  return networkSyncSnapshot;
}

export function subscribeNetworkIssue(listener: () => void): () => void {
  networkListeners.add(listener);
  return () => {
    networkListeners.delete(listener);
  };
}

export const registerAuthSessionCallbacks = (
  callbacks: AuthSessionCallbacks | null
): void => {
  sessionCallbacks = callbacks;
};

// ============================================================================
// KHỞI TẠO AXIOS INSTANCE & INTERCEPTORS
// ============================================================================
export const axiosClient: AxiosInstance = create({
  baseURL: API_BASE_URL,
  timeout: 12000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

export class ApiRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export type MobileStaffRole = 'SERVICE_ADVISOR' | 'TECHNICIAN' | 'CAR_SALES_STAFF';

type IdentityTokens = {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  user: {
    id: string;
    username?: string;
    displayName?: string | null;
    email?: string | null;
    phone?: string | null;
    department?: string | null;
    roles: string[];
    mustChangePassword?: boolean;
  };
};

export type StaffSessionProfile = {
  userId: string;
  username?: string;
  displayName?: string;
  email?: string;
  phone?: string;
  department?: string;
  signedInAt: number;
  expiresAt: number;
};

type StaffSession = {
  role: MobileStaffRole;
  tokens: IdentityTokens;
  username?: string;
  signedInAt: number;
  expiresAt: number;
  refresh?: Promise<string>;
};

// Persist encrypted staff session into native SecureStore (iOS Keychain / Android Keystore)
// using a compact v2 record (~220 bytes — omits the large RS256 accessToken so Android never
// hits the 2KB SecureStore limit and every cold/biometric restore validates via /refresh).
const identityClient = create({ timeout: 12000 });
let staffSession: StaffSession | undefined;

export type StaffUserSessionReason = 'signIn' | 'restore' | 'lock' | 'signOut';
type StaffUserSessionListener = (
  userId: string | null,
  reason: StaffUserSessionReason,
) => void;
const staffUserSessionListeners = new Set<StaffUserSessionListener>();

function notifyStaffUserSession(
  userId: string | null,
  reason: StaffUserSessionReason,
): void {
  const cleanId = typeof userId === 'string' && userId.trim() ? userId.trim().toLowerCase() : null;
  staffUserSessionListeners.forEach((listener) => listener(cleanId, reason));
}

export function getActiveStaffUserIdSnapshot(): string | null {
  return staffSession ? staffSession.tokens.user.id.toLowerCase() : null;
}

export function subscribeActiveStaffUser(listener: StaffUserSessionListener): () => void {
  staffUserSessionListeners.add(listener);
  return () => {
    staffUserSessionListeners.delete(listener);
  };
}

type PersistedStaffSessionV2 = {
  v: 2;
  role: MobileStaffRole;
  refreshToken: string;
  userId: string;
  username?: string;
  roles: string[];
  mustChangePassword?: boolean;
};

type LegacyPersistedStaffSession = {
  role: MobileStaffRole;
  tokens: IdentityTokens;
  expiresAt: number;
};

type NormalizedPersistedSession = {
  role: MobileStaffRole;
  tokens: IdentityTokens;
  username?: string;
  expiresAt: number;
};

async function persistStaffSession(session: StaffSession): Promise<boolean> {
  if (Platform.OS === 'web' || typeof SecureStore.setItemAsync !== 'function') return false;
  try {
    const cleanUsername =
      (typeof session.tokens.user.username === 'string' && session.tokens.user.username.trim()) ||
      (typeof session.username === 'string' && session.username.trim()) ||
      undefined;
    const payload: PersistedStaffSessionV2 = {
      v: 2,
      role: session.role,
      refreshToken: session.tokens.refreshToken,
      userId: session.tokens.user.id,
      ...(cleanUsername ? { username: cleanUsername } : {}),
      roles: session.tokens.user.roles,
      ...(session.tokens.user.mustChangePassword ? { mustChangePassword: true } : {}),
    };
    await SecureStore.setItemAsync(STAFF_SESSION_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

async function clearPersistedStaffSession(): Promise<void> {
  if (Platform.OS === 'web' || typeof SecureStore.deleteItemAsync !== 'function') return;
  try {
    await SecureStore.deleteItemAsync(STAFF_SESSION_KEY);
    await SecureStore.deleteItemAsync(BIOMETRIC_ENROLLMENT_KEY);
  } catch {
    // Ignore cleanup errors when key does not exist.
  }
}

async function readPersistedStaffSession(): Promise<NormalizedPersistedSession | null> {
  if (Platform.OS === 'web' || typeof SecureStore.getItemAsync !== 'function') return null;
  try {
    const raw = await SecureStore.getItemAsync(STAFF_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedStaffSessionV2 & LegacyPersistedStaffSession>;
    if (!parsed || !['SERVICE_ADVISOR', 'TECHNICIAN', 'CAR_SALES_STAFF'].includes(String(parsed.role))) {
      return null;
    }

    // Compact v2 format (refreshToken + minimal identity claims; always refreshes on restore)
    if (
      parsed.v === 2 &&
      typeof parsed.refreshToken === 'string' &&
      parsed.refreshToken.length > 0 &&
      typeof parsed.userId === 'string' &&
      /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(parsed.userId) &&
      Array.isArray(parsed.roles)
    ) {
      const cleanUsername = typeof parsed.username === 'string' && parsed.username.trim()
        ? parsed.username.trim()
        : undefined;
      return {
        role: parsed.role as MobileStaffRole,
        username: cleanUsername,
        expiresAt: 0,
        tokens: {
          accessToken: '',
          refreshToken: parsed.refreshToken,
          tokenType: 'Bearer',
          expiresIn: 0,
          user: {
            id: parsed.userId,
            ...(cleanUsername ? { username: cleanUsername } : {}),
            roles: parsed.roles.filter((r): r is string => typeof r === 'string'),
            mustChangePassword: Boolean(parsed.mustChangePassword),
          },
        },
      };
    }

    // Legacy v1 format fallback for seamless upgrade without forcing re-login
    if (typeof parsed.expiresAt !== 'number' || !Number.isFinite(parsed.expiresAt)) {
      return null;
    }
    const tokens = requireIdentityTokens(parsed.tokens);
    const cleanUsername = typeof tokens.user.username === 'string' && tokens.user.username.trim()
      ? tokens.user.username.trim()
      : undefined;
    return {
      role: parsed.role as MobileStaffRole,
      username: cleanUsername,
      tokens,
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

export function requireSecureStaffUrl(value: string): string {
  const url = new URL(value);
  const local = typeof __DEV__ !== 'undefined' && __DEV__ &&
    ['localhost', '127.0.0.1', '10.0.2.2'].includes(url.hostname);
  if (url.username || url.password || (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))) {
    throw new Error('Kết nối tài khoản nhân viên yêu cầu HTTPS. HTTP chỉ dùng với máy chủ local trong bản dev.');
  }
  return value;
}

async function identityRequest<T>(action: 'login' | 'refresh' | 'logout', body: object, accessToken?: string) {
  const url = requireSecureStaffUrl(resolveServiceUrl('identity', `/auth/internal/${action}`));
  try {
    const response = await identityClient.post<{ data?: T }>(url, body, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    });
    reportNetworkSuccess();
    return response.data?.data;
  } catch (error) {
    const status = isAxiosError(error) ? error.response?.status ?? 0 : 0;
    const responseData = isAxiosError(error)
      ? (error.response?.data as { message?: unknown; code?: unknown } | undefined)
      : undefined;
    const serverMessage =
      typeof responseData?.message === 'string' && responseData.message.trim()
        ? responseData.message.trim()
        : undefined;
    const serverCode =
      typeof responseData?.code === 'string' && responseData.code.trim()
        ? responseData.code.trim()
        : undefined;
    const fallbackMessage = status === 429 ? 'Bạn đã thử quá nhiều lần. Vui lòng đợi rồi thử lại.'
      : status === 401 || status === 403 ? 'Identity từ chối thông tin xác thực. Vui lòng kiểm tra tài khoản.'
      : status ? `Identity chưa xử lý được yêu cầu (HTTP ${status}).`
      : 'Không kết nối được Identity. Kiểm tra mạng và địa chỉ Gateway rồi thử lại.';
    const message = status > 0 && serverMessage ? serverMessage : fallbackMessage;
    if (status === 0) reportNetworkError(message);
    throw new ApiRequestError(message, status, serverCode);
  }
}

function requireIdentityTokens(tokens?: IdentityTokens): IdentityTokens {
  if (!tokens || typeof tokens.accessToken !== 'string' || !tokens.accessToken ||
      typeof tokens.refreshToken !== 'string' || !tokens.refreshToken || tokens.tokenType !== 'Bearer' ||
      !Number.isFinite(tokens.expiresIn) || tokens.expiresIn <= 0 ||
      typeof tokens.user?.id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(tokens.user.id) ||
      !Array.isArray(tokens.user.roles)) {
    throw new Error('Identity trả về phiên đăng nhập không hợp lệ.');
  }
  return tokens;
}

async function revokeIdentityTokens(tokens: IdentityTokens) {
  await identityRequest('logout', { refreshToken: tokens.refreshToken }, tokens.accessToken).catch(() => undefined);
}

function expireStaffSession(session: StaffSession, silent = false) {
  if (staffSession !== session) return;
  staffSession = undefined;
  void clearPersistedStaffSession();
  notifyStaffUserSession(null, 'signOut');
  if (!silent) {
    sessionCallbacks?.onUnauthorized('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  }
}

function hasStaffRole(roles: readonly string[], target: MobileStaffRole): boolean {
  return roles.some((role) => typeof role === 'string' &&
    role.trim().toUpperCase().replace(/^ROLE_/, '') === target);
}

export type SessionRestoreResult =
  | { status: 'restored'; role: MobileStaffRole }
  | { status: 'expired' }
  | { status: 'offline'; message: string };

export const identitySession = {
  async signIn(identifier: string, password: string, allowedRoles: readonly MobileStaffRole[]) {
    const cleanIdentifier = identifier.trim();
    const tokens = requireIdentityTokens(await identityRequest<IdentityTokens>('login', {
      identifier: cleanIdentifier, password, rememberMe: false,
    }));
    const role = allowedRoles.find((candidate) => hasStaffRole(tokens.user.roles, candidate));
    if (!role || tokens.user.mustChangePassword) {
      await revokeIdentityTokens(tokens);
      throw new Error(role
        ? 'Tài khoản cần đổi mật khẩu trên cổng nhân viên trước khi đăng nhập mobile.'
        : 'Tài khoản không có quyền vào vai trò đã chọn trên mobile.');
    }
    const resolvedUsername =
      (typeof tokens.user.username === 'string' && tokens.user.username.trim()) || cleanIdentifier.toLowerCase();
    const now = Date.now();
    staffSession = {
      role,
      tokens,
      username: resolvedUsername,
      signedInAt: now,
      expiresAt: now + tokens.expiresIn * 1000,
    };
    await persistStaffSession(staffSession);
    notifyStaffUserSession(tokens.user.id, 'signIn');
    return role;
  },

  /**
   * Ensures the current active in-RAM session for `role` is safely written into native
   * SecureStore and readable back before enabling biometric quick-unlock.
   */
  async ensurePersistedSession(role: MobileStaffRole): Promise<boolean> {
    const current = staffSession;
    if (!current || current.role !== role) return false;
    const saved = await persistStaffSession(current);
    if (!saved) return false;
    return identitySession.hasPersistedSession(role, current.tokens.user.id);
  },

  /**
   * Checks whether an encrypted shift session for the given role (and optional userId)
   * currently exists in native SecureStore (used to prevent orphan biometric prompts).
   */
  async hasPersistedSession(role: MobileStaffRole, expectedUserId?: string): Promise<boolean> {
    const persisted = await readPersistedStaffSession();
    if (!persisted || persisted.role !== role) return false;
    if (expectedUserId && persisted.tokens.user.id.toLowerCase() !== expectedUserId.toLowerCase()) {
      return false;
    }
    return hasStaffRole(persisted.tokens.user.roles, role) && !persisted.tokens.user.mustChangePassword;
  },

  /**
   * Restores a valid shift session from native SecureStore with detailed status.
   * When `forceRefresh` is true (e.g. biometric unlock), always validates against
   * Identity /refresh so revoked, locked, or role-changed accounts are rejected immediately.
   */
  async restoreSessionWithStatus(
    allowedRoles: readonly MobileStaffRole[],
    options: { forceRefresh?: boolean; expectedUserId?: string } = {},
  ): Promise<SessionRestoreResult> {
    const { forceRefresh = false, expectedUserId } = options;
    if (!forceRefresh && staffSession && allowedRoles.includes(staffSession.role)) {
      if (!expectedUserId || staffSession.tokens.user.id.toLowerCase() === expectedUserId.toLowerCase()) {
        return { status: 'restored', role: staffSession.role };
      }
    }
    const persisted = await readPersistedStaffSession();
    if (!persisted) return { status: 'expired' };
    const matchesUser =
      !expectedUserId || persisted.tokens.user.id.toLowerCase() === expectedUserId.toLowerCase();
    if (
      !allowedRoles.includes(persisted.role) ||
      !matchesUser ||
      !hasStaffRole(persisted.tokens.user.roles, persisted.role) ||
      persisted.tokens.user.mustChangePassword
    ) {
      await clearPersistedStaffSession();
      return { status: 'expired' };
    }
    const candidate: StaffSession = {
      role: persisted.role,
      tokens: persisted.tokens,
      username: persisted.username,
      signedInAt: Date.now(),
      expiresAt: forceRefresh ? 0 : persisted.expiresAt,
    };
    staffSession = candidate;
    try {
      await identitySession.accessToken(candidate.role);
      notifyStaffUserSession(candidate.tokens.user.id, 'restore');
      return { status: 'restored', role: candidate.role };
    } catch (error) {
      if (error instanceof ApiRequestError && [401, 403].includes(error.status)) {
        expireStaffSession(candidate, true);
        return { status: 'expired' };
      }
      if (staffSession === candidate) {
        // Keep SecureStore intact during transient offline startup; caller decides retry UX.
        staffSession = undefined;
      }
      return {
        status: 'offline',
        message:
          error instanceof Error
            ? error.message
            : 'Không kết nối được Identity để xác thực phiên. Vui lòng kiểm tra mạng và thử lại.',
      };
    }
  },

  /**
   * Restores a valid shift session from native SecureStore on cold launch so
   * staff do not lose their session when the OS closes the background process.
   * Silently clears expired/revoked credentials without triggering error modals.
   */
  async restoreSession(allowedRoles: readonly MobileStaffRole[]): Promise<MobileStaffRole | null> {
    const outcome = await identitySession.restoreSessionWithStatus(allowedRoles);
    return outcome.status === 'restored' ? outcome.role : null;
  },

  /**
   * Locks the active RAM session without revoking the refresh token on server
   * or wiping SecureStore — used for bank-grade Quick Lock when Face ID / Biometric
   * unlock is enrolled on a personal staff device.
   */
  lockSession(): void {
    staffSession = undefined;
    notifyStaffUserSession(null, 'lock');
  },

  userId(role: MobileStaffRole): string | undefined {
    return staffSession?.role === role ? staffSession.tokens.user.id.toLowerCase() : undefined;
  },

  username(role: MobileStaffRole): string | undefined {
    if (staffSession?.role !== role) return undefined;
    return (
      (typeof staffSession.tokens.user.username === 'string' && staffSession.tokens.user.username.trim()) ||
      staffSession.username ||
      undefined
    );
  },

  profile(role: MobileStaffRole): StaffSessionProfile | null {
    if (staffSession?.role !== role) return null;
    const u = staffSession.tokens.user;
    const clean = (value?: string | null) =>
      typeof value === 'string' && value.trim() ? value.trim() : undefined;
    return {
      userId: u.id.toLowerCase(),
      username: clean(u.username) ?? staffSession.username,
      displayName: clean(u.displayName),
      email: clean(u.email),
      phone: clean(u.phone),
      department: clean(u.department),
      signedInAt: staffSession.signedInAt,
      expiresAt: staffSession.expiresAt,
    };
  },

  async accessToken(role?: MobileStaffRole): Promise<string> {
    const session = staffSession;
    if (!session || (role && session.role !== role)) throw new ApiRequestError('Vui lòng đăng nhập lại.', 401);
    if (session.expiresAt - Date.now() > 30_000) return session.tokens.accessToken;
    session.refresh ??= (async () => {
      try {
        const tokens = requireIdentityTokens(await identityRequest<IdentityTokens>('refresh', {
          refreshToken: session.tokens.refreshToken,
        }));
        const sameUser = tokens.user.id.toLowerCase() === session.tokens.user.id.toLowerCase();
        session.tokens = tokens;
        if (typeof tokens.user.username === 'string' && tokens.user.username.trim()) {
          session.username = tokens.user.username.trim();
        }
        session.expiresAt = Date.now() + tokens.expiresIn * 1000;
        if (staffSession !== session) throw new ApiRequestError('Phiên đăng nhập đã kết thúc.', 401);
        if (!sameUser || !hasStaffRole(tokens.user.roles, session.role) || tokens.user.mustChangePassword) {
          expireStaffSession(session);
          await revokeIdentityTokens(tokens);
          throw new ApiRequestError('Quyền truy cập đã thay đổi. Vui lòng đăng nhập lại.', 403);
        }
        await persistStaffSession(session);
        return tokens.accessToken;
      } catch (error) {
        if (error instanceof ApiRequestError && [401, 403].includes(error.status)) expireStaffSession(session);
        throw error;
      } finally {
        session.refresh = undefined;
      }
    })();
    return session.refresh;
  },

  async refreshAccessToken(role?: MobileStaffRole, rejectedAuthorization?: unknown): Promise<string> {
    const session = staffSession;
    if (!session || (role && session.role !== role)) {
      throw new ApiRequestError('Vui lòng đăng nhập tài khoản nhân viên.', 401);
    }
    // If another concurrent request already rotated the access token, reuse the fresh token directly.
    if (
      typeof rejectedAuthorization === 'string' &&
      session.tokens.accessToken &&
      rejectedAuthorization !== `Bearer ${session.tokens.accessToken}` &&
      Date.now() < session.expiresAt - 30_000
    ) {
      return session.tokens.accessToken;
    }
    session.expiresAt = 0;
    return identitySession.accessToken(role);
  },

  rejectAccessToken(authorization: unknown) {
    if (staffSession && authorization === `Bearer ${staffSession.tokens.accessToken}`) expireStaffSession(staffSession);
  },

  async signOut(): Promise<void> {
    const session = staffSession;
    staffSession = undefined;
    await clearPersistedStaffSession();
    notifyStaffUserSession(null, 'signOut');
    if (!session) return;
    await session.refresh?.catch(() => undefined);
    await revokeIdentityTokens(session.tokens);
  },
};

// 1. Request Interceptor: Tự động gắn Authorization: Bearer <JWT>
axiosClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    if (staffSession) requireSecureStaffUrl(axiosClient.getUri(config));
    const token = staffSession ? await identitySession.accessToken() : await tokenStorage.getToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error: unknown) => Promise.reject(error)
);

// 2. Response Interceptor: Bắt lỗi 401 (Hết phiên) & Lỗi mất kết nối mạng/Timeout
axiosClient.interceptors.response.use(
  (response) => {
    reportNetworkSuccess();
    return response;
  },
  async (error: AxiosError<{ message?: string; error?: string; code?: string }>) => {
    if (error instanceof Error && !isAxiosError(error)) return Promise.reject(error);
    if (error.code === 'ERR_CANCELED') return Promise.reject(error);
    // Trường hợp 1: Không nhận được phản hồi từ Server (Mất mạng, sai IP LAN, hoặc Timeout)
    if (!error.response) {
      const friendlyNetMsg =
        error.code === 'ECONNABORTED'
          ? 'Yêu cầu tới máy chủ Mekong Auto 3S bị quá thời gian chờ (Timeout). Vui lòng kiểm tra kết nối mạng!'
          : 'Không thể kết nối tới máy chủ Backend. Vui lòng kiểm tra Wi-Fi/LAN hoặc địa chỉ IP trong cấu hình!';

      reportNetworkError(friendlyNetMsg);
      sessionCallbacks?.onNetworkError?.(friendlyNetMsg);
      return Promise.reject(new Error(friendlyNetMsg));
    }

    const { status, data } = error.response;

    // Trường hợp 2: Lỗi 401 Unauthorized (Token hết hạn hoặc khóa RSA máy chủ vừa xoay vòng)
    if (status === 401) {
      const requestConfig = error.config as (InternalAxiosRequestConfig & { _staffAuthRetried?: boolean }) | undefined;
      const sentAuth = requestConfig?.headers?.Authorization;
      if (typeof sentAuth === 'string' && sentAuth.startsWith('Bearer ') && staffSession) {
        if (requestConfig && !requestConfig._staffAuthRetried) {
          requestConfig._staffAuthRetried = true;
          try {
            const refreshedToken = await identitySession.refreshAccessToken(undefined, sentAuth);
            requestConfig.headers.Authorization = `Bearer ${refreshedToken}`;
            return await axiosClient.request(requestConfig);
          } catch (refreshError) {
            if (refreshError instanceof ApiRequestError) {
              return Promise.reject(refreshError);
            }
            return Promise.reject(new ApiRequestError('Identity từ chối phiên đăng nhập (401).', status));
          }
        }
        identitySession.rejectAccessToken(sentAuth);
        return Promise.reject(new ApiRequestError('Identity từ chối phiên đăng nhập (401).', status));
      }
      await tokenStorage.clearAuth();
      if (!isHandling401) {
        isHandling401 = true;
        const expiredMsg =
          data?.message ||
          'Phiên đăng nhập của bạn đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại để tiếp tục.';
        sessionCallbacks?.onUnauthorized(expiredMsg);
        setTimeout(() => {
          isHandling401 = false;
        }, 1500);
      }
      return Promise.reject(new ApiRequestError('Phiên đăng nhập đã hết hạn (401).', status));
    }

    // Trường hợp 3: Lỗi phân quyền 403 hoặc lỗi nghiệp vụ từ Backend (400, 404, 409, 500)
    const serverMsg =
      data?.message ||
      data?.error ||
      (status === 403
        ? 'Tài khoản của bạn không có quyền thực hiện thao tác này (RBAC 403).'
        : status === 409
        ? 'Dữ liệu đang bị xung đột bởi thao tác đồng thời từ người dùng khác (409 Conflict).'
        : `Lỗi xử lý từ máy chủ (Mã lỗi HTTP ${status}).`);

    return Promise.reject(new ApiRequestError(serverMsg, status, data?.code));
  }
);
