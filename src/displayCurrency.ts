export function publicCurrencySymbol(currency: string): string {
  return currency.toUpperCase() === "WETH" ? "ETH" : currency;
}
