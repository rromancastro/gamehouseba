export function moneyCents(value) {
  if (value == null) return null;
  const text = String(value);
  if (!/^-?\d+(\.\d{1,2})?$/.test(text)) throw Error('INVALID_AMOUNT_IN_DATABASE');
  const [whole, fraction = ''] = text.replace('-', '').split('.');
  return (Number(whole) * 100 + Number(fraction.padEnd(2, '0'))) * (text.startsWith('-') ? -1 : 1);
}

const clean = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const fiscalMethods = new Set(['creditCard', 'paypal', 'bankTransfer', 'checque', 'debitCard', 'existingCredit', 'accountCredit', 'moneyVoucher']);

// Dashboard rule: every promotion classifies the full booking as cash.
// Bookings without a promotion retain their recorded payment classification.
export function bookingCashCents(row) {
  const hasCode = Boolean(clean(row.promotion_name));
  if (row.gross == null) return hasCode || row.paid > 0 ? null : 0;
  if (hasCode) return row.gross;
  const payments = row.booking_payments;
  if (!Array.isArray(payments)) {
    return row.paid > 0 ? null : hasCode ? row.gross : 0;
  }
  let cash = 0, fiscal = 0;
  for (const payment of payments) {
    const amount = moneyCents(payment.amount?.amount);
    if (amount == null || payment.amount?.currency !== 'ARS') return null;
    const method = payment.paymentMethod;
    const other = clean(payment.paymentMethodOther);
    if (method === 'cash' || (method === 'other' && other === 'efectivo')) cash += amount;
    else if (fiscalMethods.has(method) || (method === 'other' && other)) fiscal += amount;
    else return null;
  }
  // Bookeo may only expose some payments with the current API permissions.
  if (row.paid == null || cash + fiscal !== row.paid || cash < 0 || fiscal < 0) return null;
  const gross = Math.max(0, row.gross);
  const fiscalPaid = Math.min(gross, fiscal);
  const cashPaid = Math.min(gross - fiscalPaid, cash);
  return cashPaid + (hasCode ? Math.max(0, gross - cashPaid - fiscalPaid) : 0);
}
