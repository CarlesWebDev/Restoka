import { describe, expect, test } from "bun:test";
import {
  dailyUsage,
  daysLeft,
  orderCost,
  orderPacks,
  servingCostChange,
  stockOnArrival,
  stockStatus,
} from "./calculations";

// The out-of-stock story: 12 L of milk used per day, 12 L left when the order arrives.
const milk = { usage: 12_000, onArrival: 12_000, shelfLifeDays: 5, packSize: 1_000 };

describe("stock estimate", () => {
  test("usage is the average over the days covered", () => {
    expect(dailyUsage(168_000, 14)).toBe(12_000);
    expect(dailyUsage(36_000, 3)).toBe(12_000);
  });

  test("no usage means no estimate, not zero", () => {
    expect(dailyUsage(0, 14)).toBeNull();
    expect(dailyUsage(0, 0)).toBeNull();
    expect(daysLeft(24_000, null)).toBeNull();
    expect(stockStatus(null, 1)).toBeNull();
  });

  test("days left and status", () => {
    expect(daysLeft(24_000, 12_000)).toBe(2);
    expect(stockStatus(2, 1)).toBe("critical");
    expect(stockStatus(2.1, 1)).toBe("low");
    expect(stockStatus(4, 1)).toBe("low");
    expect(stockStatus(4.1, 1)).toBe("safe");
  });

  test("stock on arrival never goes below zero", () => {
    expect(stockOnArrival(24_000, 12_000, 1)).toBe(12_000);
    expect(stockOnArrival(5_000, 12_000, 1)).toBe(0);
  });
});

describe("order size", () => {
  test("covers 4 days, or the supplier's minimum if that is more", () => {
    expect(orderPacks({ ...milk, minOrderPacks: 1 })).toBe(36);
    expect(orderPacks({ ...milk, minOrderPacks: 60 })).toBe(60);
  });

  test("rounds up to whole packs", () => {
    expect(orderPacks({ ...milk, packSize: 5_000, minOrderPacks: 1 })).toBe(8);
  });

  test("a repeating decimal in the usage does not add a pack", () => {
    // 7 pcs over 3 days: two days need 4.67, 1.67 is left on arrival, so exactly 3.
    const usage = 7 / 3;
    const onArrival = stockOnArrival(4, usage, 1);
    expect(
      orderPacks({ usage, onArrival, shelfLifeDays: 2, packSize: 1, minOrderPacks: 1 }),
    ).toBe(3);
  });

  test("never covers more days than the shelf life", () => {
    expect(orderPacks({ ...milk, shelfLifeDays: 2, minOrderPacks: 1 })).toBe(12);
  });

  test("is null when the stock is already enough", () => {
    expect(orderPacks({ ...milk, onArrival: 48_000, minOrderPacks: 1 })).toBeNull();
  });
});

describe("order cost", () => {
  test("supplier A: 60 L wastes 12 L and costs Rp22,500 per usable liter", () => {
    expect(orderCost({ ...milk, packs: 60, pricePerPack: 18_000, shippingCost: 0 })).toEqual({
      orderQty: 60_000,
      wasteQty: 12_000,
      totalCost: 1_080_000,
      costPerUnit: 22.5,
    });
  });

  test("supplier B: 36 L wastes nothing and costs about Rp19,917 per liter", () => {
    const cost = orderCost({ ...milk, packs: 36, pricePerPack: 19_500, shippingCost: 15_000 });
    expect(cost).toMatchObject({ orderQty: 36_000, wasteQty: 0, totalCost: 717_000 });
    expect(cost!.costPerUnit * 1_000).toBeCloseTo(19_916.67, 1);
  });

  test("is null when nothing is usable", () => {
    expect(
      orderCost({ ...milk, onArrival: 60_000, packs: 1, pricePerPack: 18_000, shippingCost: 0 }),
    ).toBeNull();
  });
});

describe("menu impact", () => {
  test("milk from Rp18,000 to Rp22,000 per liter adds Rp600 to a 150 ml serving", () => {
    expect(
      servingCostChange(
        150,
        { pricePerPack: 18_000, packSize: 1_000 },
        { pricePerPack: 22_000, packSize: 1_000 },
      ),
    ).toBe(600);
  });

  test("compares prices across different pack sizes", () => {
    expect(
      servingCostChange(
        150,
        { pricePerPack: 18_000, packSize: 1_000 },
        { pricePerPack: 100_000, packSize: 5_000 },
      ),
    ).toBe(300);
  });
});
