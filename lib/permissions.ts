import { cookies } from 'next/headers';
import { Role } from '@prisma/client';
import { SessionPayload, verifySession } from './jwt';

export type PermissionResult =
  | { authorized: true; user: SessionPayload }

  | { authorized: false; status: 401 | 403; error: string };

export const ROLE_HOME_ROUTES: Record<Role, string> = {
  CUSTOMER: '/customer',
  WORKER: '/worker',
  OFFICE: '/office',
};

/**
 * Centralized server-side RBAC helper used by both API route handlers and Server Component pages.
 * Takes allowed roles and returns a pure discriminated union so APIs return 401/403 JSON
 * while pages redirect cleanly without duplicating auth/role logic.
 */
export async function requireRole(allowedRoles: Role[]): Promise<PermissionResult> {
  const cookieStore = await cookies();
  const token = cookieStore.get('karigar_session')?.value;
  const user = await verifySession(token);

  if (!user) {
    return {
      authorized: false,
      status: 401,
      error: 'Authentication required. Please sign in.',
    };
  }

  if (!allowedRoles.includes(user.role)) {
    return {
      authorized: false,
      status: 403,
      error: `Forbidden: Role '${user.role}' does not have access to this resource.`,
    };
  }

  return {
    authorized: true,
    user,
  };
}
