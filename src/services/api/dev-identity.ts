import type { UserRole } from '../../domain/models';

// Until sign-in exists the API acts as the seeded user for the role picked in the role switcher.
const DEV_USER_IDS: Record<UserRole, number> = { admin: 1, analyst: 2, patient: 3, clinician: 4 };

let devUserId: number | null = null;

export function setDevRole(role: UserRole | null): void {
  devUserId = role ? DEV_USER_IDS[role] : null;
}

export function devUserHeaders(): Record<string, string> {
  return devUserId ? { 'X-Dev-User': String(devUserId) } : {};
}
