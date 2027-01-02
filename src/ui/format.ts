export const formatMoney = (amount: number): string => `$${amount.toLocaleString('en-US')}`;

/** Small fish keep two decimals, big ones none. */
export function formatKg(kg: number): string {
  const digits = kg < 10 ? 2 : kg < 100 ? 1 : 0;
  return `${kg.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })} kg`;
}
