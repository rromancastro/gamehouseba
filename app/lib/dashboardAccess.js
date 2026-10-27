// Dashboard access is restricted independently from other administration tools.
export const canAccessDashboard = (email) =>
  String(email || '').trim().toLowerCase() === 'gamehouse@admin.com';
