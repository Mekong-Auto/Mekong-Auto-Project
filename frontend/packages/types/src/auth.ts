export interface CurrentUser {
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
}

export interface AuthSession {
  accessToken: string;
  refreshToken?: string;
  user: CurrentUser;
}
