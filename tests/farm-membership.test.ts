import { describe, expect, test } from 'bun:test';
import {
  buildFarmMembershipPayload,
  buildNewUserProfileUpdate,
} from '../supabase/functions/manage-users/farm-membership';

describe('farm user enrollment', () => {
  test('links the new user to the farm selected by the administrator', () => {
    expect(buildFarmMembershipPayload('selected-farm-id', 'new-user-id')).toEqual({
      farm_id: 'selected-farm-id',
      user_id: 'new-user-id',
      role: 'member',
    });
  });

  test('preserves the assigned account role and provided contact details', () => {
    expect(buildNewUserProfileUpdate('staff', '+254700000000', 'Nyeri')).toEqual({
      role: 'staff',
      phone: '+254700000000',
      farm_location: 'Nyeri',
    });
  });
});