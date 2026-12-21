// Stock and cost formulas. No database and no AI here.
// Quantities are in the ingredient's unit (ml, gram, or pcs). Money is rupiah.

// An order should cover this many days, counted from its arrival.
export const TARGET_DAYS = 4;

export type StockStatus = "critical" | "low" | "safe";

type Price = { pricePerPack: number; packSize: number };

// Divisions like 1/3 leave tiny errors, and rounding 36.000000001 up would order
// one pack too many. Drop those errors first.
function roundUp(value: number): number {
  return Math.ceil(Number(value.toFixed(6)));
}

// null means there is nothing to estimate from, which is not the same as zero.
export function dailyUsage(totalUsed: number, daysCovered: number): number | null {
  return totalUsed > 0 && daysCovered > 0 ? totalUsed / daysCovered : null;
}

export function daysLeft(stockQty: number, usage: number | null): number | null {
  return usage === null ? null : stockQty / usage;
}

export function stockStatus(days: number | null, leadTimeDays: number): StockStatus | null {
  if (days === null) return null;
  if (days <= leadTimeDays + 1) return "critical";
  return days <= 4 ? "low" : "safe";
}

export function stockOnArrival(stockQty: number, usage: number, leadTimeDays: number): number {
  return Math.max(0, stockQty - usage * leadTimeDays);
}

// Packs to order, or null when the stock already covers the target days.
export function orderPacks(input: {
  usage: number;
  onArrival: number;
  shelfLifeDays: number;
  packSize: number;
  minOrderPacks: number;
}): number | null {
  const days = Math.min(TARGET_DAYS, input.shelfLifeDays);
  const packs = roundUp((input.usage * days - input.onArrival) / input.packSize);
  return packs > 0 ? Math.max(packs, input.minOrderPacks) : null;
}

// Stock on arrival is used first. Whatever cannot be used within the shelf life
// is waste, so the cost is spread over the usable part only.
export function orderCost(input: {
  usage: number;
  onArrival: number;
  shelfLifeDays: number;
  packSize: number;
  packs: number;
  pricePerPack: number;
  shippingCost: number;
}): { orderQty: number; wasteQty: number; totalCost: number; costPerUnit: number } | null {
  const orderQty = input.packSize * input.packs;
  const usableMax = Math.max(0, input.usage * input.shelfLifeDays - input.onArrival);
  const wasteQty = Math.max(0, roundUp(orderQty - usableMax));
  const usableQty = orderQty - wasteQty;
  if (usableQty <= 0) return null;

  const totalCost = input.pricePerPack * input.packs + input.shippingCost;
  return { orderQty, wasteQty, totalCost, costPerUnit: totalCost / usableQty };
}

// How much more (or less) one serving costs, in whole rupiah.
export function servingCostChange(qtyPerServing: number, oldPrice: Price, newPrice: Price): number {
  const perUnit = (price: Price) => price.pricePerPack / price.packSize;
  return Math.round((perUnit(newPrice) - perUnit(oldPrice)) * qtyPerServing);
}
