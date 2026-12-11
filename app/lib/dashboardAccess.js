// Dashboard permissions are independent from other administration tools.
const normalize = email => String(email || '').trim().toLowerCase();
export const canViewDashboardBilling = email => normalize(email) === 'gamehouse@admin.com';
export const canAccessDashboard = email => canViewDashboardBilling(email) || normalize(email) === 'jhonatan@staff.com';
const billingFields = new Set([
  'revenue', 'revenueChange', 'revenueGrowth', 'cash', 'cashRate', 'billingPending',
  'fiscal', 'fiscalRate', 'vat', 'paid', 'ticket', 'perPerson',
]);
// Strip billing at every nesting level before serializing the report to the client.
// Preserve all other sections, including prices, counts, comparisons and filters.
function withoutBilling(value) {
  if (Array.isArray(value)) return value.map(withoutBilling);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !billingFields.has(key))
    .map(([key, item]) => [key, withoutBilling(item)]));
}
export function dashboardReportForUser(report, email) {
  if (canViewDashboardBilling(email)) return report;
  if (!canAccessDashboard(email)) throw new Error('Unauthorized dashboard access');
  return withoutBilling(report);
}
