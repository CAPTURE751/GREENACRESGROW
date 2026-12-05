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