import { describe, expect, test } from 'bun:test';
import { canManagePaymentStatus } from '../src/lib/payment-status-access';

describe('payment status permissions', () => {
  test('admins and staff can manage payment statuses', () => {
    expect(canManagePaymentStatus('admin')).toBe(true);
    expect(canManagePaymentStatus('staff')).toBe(true);
  });

  test('farmers cannot manage payment statuses', () => {
    expect(canManagePaymentStatus('farmer')).toBe(false);
  });
});