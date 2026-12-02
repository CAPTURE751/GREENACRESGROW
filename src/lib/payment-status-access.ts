export function canManagePaymentStatus(role: string | null | undefined): boolean {
  return role === 'admin' || role === 'staff';
}