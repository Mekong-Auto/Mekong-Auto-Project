import { normalizeRole, useAuth } from '@mekong/auth';

export function useDirectorDataAccess() {
  const { user, session } = useAuth();
  const isGeneralManager = user?.roles.some((role) => normalizeRole(role) === 'GENERAL_MANAGER');
  const accessToken = session?.accessToken;

  if (!isGeneralManager) {
    return { notice: 'Dữ liệu điều hành chỉ dành cho tài khoản Giám đốc đại lý.' };
  }

  if (accessToken?.startsWith('demo.')) {
    return { notice: 'Phiên demo không tải dữ liệu thực. Hãy đăng nhập bằng tài khoản Giám đốc đại lý.' };
  }

  if (!accessToken) {
    return { notice: 'Vui lòng đăng nhập lại để xem dữ liệu điều hành.' };
  }

  return { accessToken };
}
