import axios, { AxiosError } from 'axios';

/** Lỗi API thống nhất cho mọi service. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function normalizeError(error: AxiosError<{ message?: string }>): ApiError {
  const status = error.response?.status ?? 0;
  const message =
    error.response?.data?.message ??
    (status === 0 ? 'Không kết nối được workshop-service' : error.message);
  return new ApiError(status, message, error.response?.data);
}

/**
 * Client hồ sơ xe (quyền customer).
 * Base URL tương đối `/api/workshop` — Vite dev proxy chuyển tới
 * `http://localhost:8084/api/v1/services` và gắn Basic Auth ở phía proxy.
 */
export const workshopHttp = axios.create({
  baseURL: '/api/workshop',
  timeout: 15000,
  headers: { Accept: 'application/json' },
});

let workshopAccessToken: string | undefined;

/** Gắn JWT của khách cho các API workshop; gọi lại khi đăng nhập/đăng xuất/refresh token. */
export function setWorkshopAccessToken(token?: string | null): void {
  workshopAccessToken = token && !token.startsWith('demo') ? token : undefined;
}

workshopHttp.interceptors.request.use((config) => {
  if (workshopAccessToken && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${workshopAccessToken}`;
  }
  return config;
});

/**
 * Client tra cứu công khai (chỉ triệu hồi).
 * Base URL `/api/public` — proxy dùng tài khoản dịch vụ, không lộ credential ra browser.
 * Khi BE có endpoint public thật, chỉ cần đổi base URL.
 */
export const publicWorkshopHttp = axios.create({
  baseURL: '/api/public',
  timeout: 15000,
  headers: { Accept: 'application/json' },
});

/**
 * Client nghiệp vụ staff (cố vấn dịch vụ, chuyên viên bảo hành).
 * Base URL `/api/staff-workshop` — vite dev proxy chuyển tới
 * `http://localhost:8084/api/v1/services` và gắn Basic Auth của tài khoản staff.
 */
export const staffWorkshopHttp = axios.create({
  baseURL: '/api/staff-workshop',
  timeout: 15000,
  headers: { Accept: 'application/json' },
});

let staffWorkshopDevUser: string | undefined;

/**
 * Dev-only: tài khoản staff đang đăng nhập trên UI để Vite proxy chọn đúng Basic Auth
 * (xem `vite.config.ts`). Không gửi lên server thật vì proxy xoá header và interceptor chỉ chạy khi DEV.
 */
export function setStaffWorkshopDevUser(username?: string | null): void {
  staffWorkshopDevUser = username?.trim() || undefined;
}

staffWorkshopHttp.interceptors.request.use((config) => {
  if (import.meta.env.DEV && staffWorkshopDevUser) {
    config.headers['X-Staff-Dev-User'] = staffWorkshopDevUser;
  }
  return config;
});

for (const client of [workshopHttp, publicWorkshopHttp, staffWorkshopHttp]) {
  client.interceptors.response.use(
    (response) => response,
    (error: AxiosError<{ message?: string }>) => Promise.reject(normalizeError(error)),
  );
}

/** Cấu hình chung cho các client khác (giữ tương thích export cũ). */
export const httpClientConfig = { timeoutMs: 15000 };
