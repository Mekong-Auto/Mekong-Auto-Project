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

/** Gắn JWT phiên hiện tại cho các API workshop (customer & staff); gọi lại khi đăng nhập/đăng xuất/refresh token. */
export function setWorkshopAccessToken(token?: string | null): void {
  workshopAccessToken = token && !token.startsWith('demo') ? token : undefined;
}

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
 * Base URL `/api/staff-workshop` — proxy chuyển tới `workshop-service` và gửi kèm JWT Bearer.
 */
export const staffWorkshopHttp = axios.create({
  baseURL: '/api/staff-workshop',
  timeout: 15000,
  headers: { Accept: 'application/json' },
});

for (const client of [workshopHttp, staffWorkshopHttp]) {
  client.interceptors.request.use((config) => {
    if (workshopAccessToken && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${workshopAccessToken}`;
    }
    return config;
  });
}

for (const client of [workshopHttp, publicWorkshopHttp, staffWorkshopHttp]) {
  client.interceptors.response.use(
    (response) => response,
    (error: AxiosError<{ message?: string }>) => Promise.reject(normalizeError(error)),
  );
}

/** Cấu hình chung cho các client khác (giữ tương thích export cũ). */
export const httpClientConfig = { timeoutMs: 15000 };
