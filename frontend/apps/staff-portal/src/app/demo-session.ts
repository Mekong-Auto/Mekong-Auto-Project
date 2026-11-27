import type { AuthSession } from '@mekong/types';
import { permissionsForRoles } from '@mekong/auth';
import type { StaffMember } from '../data/types';

/** Tạo phiên demo cho một nhân viên — thay bằng API login thật khi backend sẵn sàng. */
export function sessionFor(member: StaffMember): AuthSession {
  return {
    accessToken: `demo.${member.id}`,
    user: {
      id: member.id,
      username: member.id,
      displayName: member.name,
      roles: [member.role],
      permissions: permissionsForRoles([member.role]),
    },
  };
}
