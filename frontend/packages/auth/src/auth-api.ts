import { apiEndpoints } from '@mekong/api-client';
import type { AuthSession } from '@mekong/types';

export type AuthPortalScope = 'internal' | 'customer';

interface ApiAuthPayload {
  data: {
    accessToken: string;
    refreshToken?: string;
    user: {
      id: string;
      username: string;
      displayName: string;
      email?: string;
      department?: string;
      userType?: 'CUSTOMER' | 'INTERNAL';
      mustChangePassword?: boolean;
      roles: string[];
      permissions: string[];
      defaultRoute?: string;
    };
  };
  message?: string;
}

export async function loginWithIdentity(
  identifier: string,
  password: string,
  portalScope: AuthPortalScope = 'internal',
): Promise<AuthSession> {
  const res = await fetch(`${apiEndpoints.auth}/api/v1/auth/${portalScope}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ identifier, password }),
  });

  const json = (await res.json().catch(() => ({}))) as Partial<ApiAuthPayload> & { message?: string };
  if (!res.ok || !json.data) {
    throw new Error(json.message ?? 'Đăng nhập thất bại. Vui lòng kiểm tra tài khoản và mật khẩu.');
  }

  return {
    accessToken: json.data.accessToken,
    refreshToken: json.data.refreshToken,
    user: json.data.user,
  };
}

export async function changeIdentityPassword(
  portalScope: AuthPortalScope,
  accessToken: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const res = await fetch(`${apiEndpoints.auth}/api/v1/auth/${portalScope}/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    credentials: 'include',
    body: JSON.stringify({ currentPassword, newPassword }),
  });

  const json = (await res.json().catch(() => ({}))) as { message?: string };
  if (!res.ok) {
    throw new Error(json.message ?? 'Không thể đổi mật khẩu.');
  }
}
