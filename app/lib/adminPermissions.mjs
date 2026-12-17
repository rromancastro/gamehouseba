export const EMPLOYEES = Object.freeze([
  { id: 'flor', name: 'Flor', email: 'flucero.gamehouse@gmail.com' },
  { id: 'emi', name: 'Emi', email: 'emilianotaffarel50@gmail.com' },
  { id: 'vicky', name: 'Vicky', email: 'eventos@gamehouseba.com' },
  { id: 'lucas', name: 'Lucas', email: 'luksariel.lr@gmail.com' },
]);
export const PARTNERS = Object.freeze([
  { id: 'ivan', name: 'Iván', email: 'ivan.gamehouse1022@gmail.com', channel: 'email', destination: 'ivan.gamehouse1022@gmail.com' },
  { id: 'macarena', name: 'Macarena', email: 'gamehouse@admin.com', channel: 'whatsapp', destination: '5491136662157' },
  { id: 'daniela', name: 'Daniela', email: 'difrancesco.daniela@gmail.com', channel: 'whatsapp', destination: '5491150299822' },
]);
export const PEOPLE = [...EMPLOYEES, ...PARTNERS];
export const normalizeEmail = value => String(value || '').trim().toLowerCase();
export function adminIdentity(email, danielaEmail = '') {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const employee = EMPLOYEES.find(person => person.email === normalized);
  if (employee) return { ...employee, role: 'employee' };
  const partner = PARTNERS.find(person => (person.id === 'daniela' ? normalizeEmail(danielaEmail) || person.email : person.email) === normalized);
  return partner ? { ...partner, email: normalized, role: 'partner' } : null;
}
function baseAdminPermissions(email, danielaEmail = '') {
  const identity = adminIdentity(email, danielaEmail);
  if (identity?.id === 'macarena') return ['reservas', 'gift-cards', 'whatsapp', 'popup', 'precios', 'expenses'];
  if (identity?.role === 'partner') return ['expenses'];
  if (identity?.role === 'employee') return ['reservas', 'gift-cards', 'whatsapp', 'popup', 'expenses', ...(['lucas', 'emi'].includes(identity.id) ? ['precios'] : [])];
  // Keep existing technical/staff accounts working; explicit people above take precedence.
  const normalized = normalizeEmail(email);
  if (normalized === 'flucero.gamehouse@gmail.com' || normalized === 'gamehouse@gmail.com' || /@(admin|staff|dev)(\.|$)/.test(normalized)) {
    return ['reservas', 'gift-cards', 'whatsapp', ...(/@(admin|dev)(\.|$)/.test(normalized) || normalized === 'flucero.gamehouse@gmail.com' ? ['popup', 'precios'] : [])];
  }
  return [];
}
export function adminPermissions(email, danielaEmail = '') {
  const permissions = baseAdminPermissions(email, danielaEmail);
  if (permissions.length > 0) permissions.push('horarios');
  const identity = adminIdentity(email, danielaEmail);
  return ['macarena', 'daniela', 'ivan', 'flor'].includes(identity?.id) ? [...permissions, 'cumpleanios'] : permissions;
}
export const hasAdminPermission = (email, section) => adminPermissions(email, typeof process !== 'undefined' ? process.env.EXPENSE_DANIELA_EMAIL : '').includes(section);
