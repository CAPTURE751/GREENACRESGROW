export const USER_ROLES = ["admin", "staff", "farmer"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export interface FarmMembershipPayload {
  farm_id: string;
  user_id: string;
  role: 'member';
}

export function buildFarmMembershipPayload(farmId: string, userId: string): FarmMembershipPayload {
  return {
    farm_id: farmId,
    user_id: userId,
    role: 'member',
  };
}

export interface NewUserProfileUpdate {
  role: UserRole;
  phone?: string;
  farm_location?: string;
}

export function buildNewUserProfileUpdate(
  role: UserRole,
  phone?: string,
  location?: string,
): NewUserProfileUpdate {
  return {
    role,
    ...(phone ? { phone } : {}),
    ...(location ? { farm_location: location } : {}),
  };
}