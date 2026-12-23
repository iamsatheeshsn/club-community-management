import { describe, expect, it } from "vitest";
import { feeMatch, isMembershipFee, planOn, type FeePlanInfo } from "@/lib/fee-match";

const plan: FeePlanInfo = { id: 1, name: "Annual Membership 2026-27", start: "2026-04-01", end: "2027-03-31", amount: 1200 };
const last: FeePlanInfo = { id: 2, name: "Annual Membership 2025-26", start: "2025-04-01", end: "2026-03-31", amount: 1000 };

describe("membership fee income", () => {
  it("belongs to the fee year of its date", () => {
    expect(planOn([plan, last], "2026-04-01")?.id).toBe(1);
    expect(planOn([plan, last], "2026-03-31")?.id).toBe(2);
    expect(planOn([plan, last], "2027-04-01")).toBeUndefined();
  });
  it("settles the fee only when the amount is exactly the fee", () => {
    expect(feeMatch(plan, { status: "UNPAID", amount: 1200 }, 1200)).toEqual({ kind: "settles", due: 1200 });
    expect(feeMatch(plan, undefined, 1200).kind).toBe("settles"); // no fee recorded for this member yet
    expect(feeMatch(plan, { status: "UNPAID", amount: 1200 }, 600)).toEqual({ kind: "differs", due: 1200 });
    expect(feeMatch(plan, { status: "UNPAID", amount: 900 }, 1200).kind).toBe("differs"); // the member's own amount counts
  });
  it("is refused when the fee is already paid, whatever the amount", () => {
    expect(feeMatch(plan, { status: "PAID", amount: 1200 }, 1200).kind).toBe("paid");
    expect(feeMatch(plan, { status: "PAID", amount: 1200 }, 50).kind).toBe("paid");
  });
  it("leaves the fee alone when it is deactivated or no fee is set", () => {
    expect(feeMatch(plan, { status: "OFF", amount: 1200 }, 1200).kind).toBe("off");
    expect(feeMatch(undefined, undefined, 1200).kind).toBe("none");
  });
  it("recognises the category by name", () => {
    expect(isMembershipFee("membership fee ")).toBe(true);
    expect(isMembershipFee("Donation")).toBe(false);
    expect(isMembershipFee(undefined)).toBe(false);
  });
});
