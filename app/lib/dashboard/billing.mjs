export function moneyCents(value) {
  if (value == null) return null;
  const text = String(value);
  if (!/^-?\d+(\.\d{1,2})?$/.test(text)) throw Error('INVALID_AMOUNT_IN_DATABASE');
  const [whole, fraction = ''] = text.replace('-', '').split('.');
  return (Number(whole) * 100 + Number(fraction.padEnd(2, '0'))) * (text.startsWith('-') ? -1 : 1);
}

const clean = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const fiscalMethods = new Set(['creditCard', 'paypal', 'bankTransfer', 'checque', 'debitCard', 'existingCredit', 'accountCredit', 'moneyVoucher']);

// The website records deposits as Mercado Pago initial payments. Never replace
// a missing deposit with the booking price or today's configured deposit amount.
export function retainedDepositCents(row) {
  if (row.paid === 0) return 0;
  if (row.paid == null || row.paid < 0 || !Array.isArray(row.booking_payments)) return null;
  let total=0,deposit=0;
  for (const payment of row.booking_payments) {
    const amount=moneyCents(payment.amount?.amount);
    if (amount == null || payment.amount?.currency !== 'ARS') return null;
    total+=amount;
    if (payment.paymentMethod === 'other' && clean(payment.paymentMethodOther).replace(/\s+/g,'') === 'mercadopago') deposit+=amount;
  }
  if (total !== row.paid || deposit < 0 || deposit > row.paid) return null;
  return deposit;
}

// Promotions classify the booking as cash except for recorded Mercado Pago
// deposits, which always remain fiscal. Use actual amounts, including refunds.
// Bookings without a promotion retain their recorded payment classification.
export function bookingCashCents(row) {
  const hasCode = Boolean(clean(row.promotion_name));
  if (row.gross == null) return hasCode || row.paid > 0 ? null : 0;
  const payments = row.booking_payments;
  if (!Array.isArray(payments)) {
    return row.paid > 0 ? null : hasCode ? row.gross : 0;
  }
  let cash = 0, fiscal = 0, mercadoPago = 0;
  for (const payment of payments) {
    const amount = moneyCents(payment.amount?.amount);
    if (amount == null || payment.amount?.currency !== 'ARS') return null;
    const method = payment.paymentMethod;
    const other = clean(payment.paymentMethodOther);
    if (method === 'other' && other.replace(/\s+/g, '') === 'mercadopago') mercadoPago += amount;
    if (method === 'cash' || (method === 'other' && other === 'efectivo')) cash += amount;
    else if (fiscalMethods.has(method) || (method === 'other' && other)) fiscal += amount;
    else return null;
  }
  // Bookeo may only expose some payments with the current API permissions.
  if (row.paid == null || cash + fiscal !== row.paid || cash < 0 || fiscal < 0) return null;
  const gross = Math.max(0, row.gross);
  if (hasCode) return gross - Math.min(gross, Math.max(0, mercadoPago));
  const fiscalPaid = Math.min(gross, fiscal);
  const cashPaid = Math.min(gross - fiscalPaid, cash);
  return cashPaid + (hasCode ? Math.max(0, gross - cashPaid - fiscalPaid) : 0);
}
