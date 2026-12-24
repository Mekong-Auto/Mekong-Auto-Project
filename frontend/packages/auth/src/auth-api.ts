import { apiEndpoints } from '@mekong/api-client';
import type { AuthSession, SessionDeviceInfo } from '@mekong/types';

export type AuthPortalScope = 'internal' | 'customer';

interface ApiAuthPayload {
  data: {
    accessToken: string;
    refreshToken?: string;
    user: AuthSession['user'];
  };
  message?: string;
}

async function parseJson<T>(res: Response, fallbackError: string): Promise<T> {
  const json = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (!res.ok) {
    throw new Error(json.message ?? fallbackError);
  }
  return json;
}

export async function loginWithIdentity(
  identifier: string,
  password: string,
  portalScope: AuthPortalScope = 'internal',
  rememberMe = false,
): Promise<AuthSession> {
  const res = await fetch(`${apiEndpoints.auth}/api/v1/auth/${portalScope}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ identifier, password, rememberMe }),
  });

  const json = await parseJson<ApiAuthPayload>(
    res,
    'Thông tin đăng nhập không chính xác hoặc tài khoản không thể đăng nhập.',
  );
  if (!json.data) {
    throw new Error('Phản hồi đăng nhập không hợp lệ.');
  }
  return {
    accessToken: json.data.accessToken,
    refreshToken: json.data.refreshToken,
    user: json.data.user,
  };
}

export async function refreshWithCookie(portalScope: AuthPortalScope): Promise<AuthSession> {
  const res = await fetch(`${apiEndpoints.auth}/api/v1/auth/${portalScope}/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'include',
  });
  const json = await parseJson<ApiAuthPayload>(res, 'Phiên đăng nhập đã hết hạn.');
  if (!json.data) {
    throw new Error('Không thể làm mới phiên đăng nhập.');
  }
  return {
    accessToken: json.data.accessToken,
    refreshToken: json.data.refreshToken,
    user: json.data.user,
  };
}

function portalScopeForSession(session: AuthSession): AuthPortalScope {
  return session.user.roles.some((role) => role === 'CUSTOMER' || role === 'ROLE_CUSTOMER')
    ? 'customer'
    : 'internal';
}

export async function logoutIdentitySession(
  session: AuthSession,
  portalScope: AuthPortalScope = portalScopeForSession(session),
): Promise<void> {
  if (!session.accessToken || session.accessToken.startsWith('demo')) return;

  const res = await fetch(`${apiEndpoints.auth}/api/v1/auth/${portalScope}/logout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${session.accessToken}`,
    },
    credentials: 'include',
    body: JSON.stringify({ refreshToken: session.refreshToken ?? '' }),
  });
  await parseJson<{ message?: string }>(res, 'Không thể đăng xuất phiên vừa tạo.');
}

export async function registerCustomer(input: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
}): Promise<{ email: string; phone: string; status: string; devOtp?: string }> {
  const res = await fetch(`${apiEndpoints.auth}/api/v1/auth/customer/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(input),
  });
  const json = await parseJson<{ data: { email: string; phone: string; status: string; devOtp?: string } }>(
    res,
    'Không thể đăng ký tài khoản.',
  );
  return json.data;
}

export async function verifyCustomerOtp(identifier: string, otp: string): Promise<void> {
  const res = await fetch(`${apiEndpoints.auth}/api/v1/auth/customer/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ identifier, otp }),
  });
  await parseJson<{ message: string }>(res, 'Mã OTP không chính xác hoặc đã hết hạn.');
}

export async function resendCustomerOtp(identifier: string): Promise<{ devOtp?: string }> {
  const res = await fetch(`${apiEndpoints.auth}/api/v1/auth/customer/resend-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ identifier }),
  });
  const json = await parseJson<{ data?: { devOtp?: string } }>(res, 'Chưa thể gửi lại mã OTP.');
  return json.data ?? {};
}

export async function forgotCustomerPassword(identifier: string): Promise<{ devOtp?: string }> {
  const res = await fetch(`${apiEndpoints.auth}/api/v1/auth/customer/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ identifier }),
  });
  const json = await parseJson<{ data?: { devOtp?: string } }>(res, 'Không thể gửi yêu cầu khôi phục.');
  return json.data ?? {};
}

export async function resetCustomerPassword(input: {
  identifier: string;
  otp: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<void> {
  const res = await fetch(`${apiEndpoints.auth}/api/v1/auth/customer/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(input),
  });
  await parseJson<{ message: string }>(res, 'Không thể đặt lại mật khẩu.');
}

export async function changeIdentityPassword(
  portalScope: AuthPortalScope,
  accessToken: string,
  currentPassword: string,
  newPassword: string,
  confirmPassword?: string,
): Promise<void> {
  const res = await fetch(`${apiEndpoints.auth}/api/v1/auth/${portalScope}/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    credentials: 'include',
    body: JSON.stringify({ currentPassword, newPassword, confirmPassword: confirmPassword ?? newPassword }),
  });
  await parseJson<{ message: string }>(res, 'Không thể đổi mật khẩu.');
}

export async function listSessions(accessToken: string): Promise<SessionDeviceInfo[]> {
  const res = await fetch(`${apiEndpoints.auth}/api/v1/auth/sessions`, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${accessToken}` },
  });
  const json = await parseJson<{ data: SessionDeviceInfo[] }>(res, 'Không tải được danh sách thiết bị.');
  return json.data ?? [];
}

export async function revokeSession(accessToken: string, sessionId: string): Promise<void> {
  const res = await fetch(`${apiEndpoints.auth}/api/v1/auth/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
    headers: { Accept: 'application/json', Authorization: `Bearer ${accessToken}` },
  });
  await parseJson<{ message: string }>(res, 'Không thể đăng xuất thiết bị.');
}

export async function logoutAllSessions(accessToken: string): Promise<void> {
  const res = await fetch(`${apiEndpoints.auth}/api/v1/auth/logout-all`, {
    method: 'POST',
    headers: { Accept: 'application/json', Authorization: `Bearer ${accessToken}` },
    credentials: 'include',
  });
  await parseJson<{ message: string }>(res, 'Không thể đăng xuất tất cả thiết bị.');
}

export async function logoutWithSession(session: AuthSession): Promise<void> {
  if (!session.accessToken || session.accessToken.startsWith('demo')) {
    return;
  }
  const portalScope: AuthPortalScope = session.user.roles.includes('CUSTOMER') ? 'customer' : 'internal';
  try {
    await fetch(`${apiEndpoints.auth}/api/v1/auth/${portalScope}/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.accessToken}`,
      },
      credentials: 'include',
      body: JSON.stringify({ refreshToken: session.refreshToken ?? '' }),
    });
  } catch {
    // Bỏ qua lỗi mạng khi đăng xuất cục bộ
  }
}
