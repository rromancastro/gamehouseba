export const parsePriceAmount = (value = '') => {
  if (value === null) return 0;
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : 0;
  const digits = value.toString().replace(/[^\d]/g, '');
  return Number(digits) || 0;
};

export const multiplyPrice = (unitPrice, quantity) => Math.round(unitPrice * 100) * quantity / 100;

// Shared with checkout: exact participant count, then the closest lower tier.
export const getPriceForPlayers = (prices = [], players, fallbackAmount) => {
  const tiers = prices.map(price => ({
    players: parsePriceAmount(price.cantidad),
    amount: parsePriceAmount(price.precio),
  })).filter(price => price.players > 0 && price.amount > 0)
    .sort((a, b) => a.players - b.players);
  return tiers.find(price => price.players === players)?.amount
    ?? tiers.filter(price => price.players <= players).at(-1)?.amount
    ?? tiers[0]?.amount
    ?? fallbackAmount;
};

export function estimateBookingPrice(prices, players, cashDiscount) {
  const unitPrice = getPriceForPlayers(prices, players, null);
  if (unitPrice == null) return null;
  const discount = cashDiscount?.code === 'SOLO_EFECTIVO' &&
    Number.isFinite(cashDiscount.perPerson) && cashDiscount.perPerson >= 0
    ? cashDiscount.perPerson : null;
  const cashUnitPrice = discount == null ? null : Math.max(0, Math.round(unitPrice * 100) - Math.round(discount * 100)) / 100;
  return {
    unitPrice, total: multiplyPrice(unitPrice, players),
    cashUnitPrice, cashTotal: cashUnitPrice == null ? null : multiplyPrice(cashUnitPrice, players),
  };
}
