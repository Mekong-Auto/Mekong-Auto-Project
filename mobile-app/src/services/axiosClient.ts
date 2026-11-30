// src/services/axiosClient.ts
import {
  create,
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

// 1. Request Interceptor: Tự động gắn Authorization: Bearer <JWT>
axiosClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const token = await tokenStorage.getToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error: unknown) => Promise.reject(error)
);

// 2. Response Interceptor: Bắt lỗi 401 (Hết phiên) & Lỗi mất kết nối mạng/Timeout
axiosClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<{ message?: string; error?: string; code?: string }>) => {
    if (error.code === 'ERR_CANCELED') return Promise.reject(error);
    // Trường hợp 1: Không nhận được phản hồi từ Server (Mất mạng, sai IP LAN, hoặc Timeout)
    if (!error.response) {
      const friendlyNetMsg =
        error.code === 'ECONNABORTED'
          ? 'Yêu cầu tới máy chủ Mekong Auto 3S bị quá thời gian chờ (Timeout). Vui lòng kiểm tra kết nối mạng!'
          : 'Không thể kết nối tới máy chủ Backend. Vui lòng kiểm tra Wi-Fi/LAN hoặc địa chỉ IP trong cấu hình!';

      sessionCallbacks?.onNetworkError?.(friendlyNetMsg);
      return Promise.reject(new Error(friendlyNetMsg));
    }

    const { status, data } = error.response;

    // Trường hợp 2: Lỗi 401 Unauthorized (Token hết hạn hoặc không hợp lệ)
    if (status === 401) {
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
