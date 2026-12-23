// What membership fee income does to the member's fee. Used by the income form (to say so before saving)
// and by the server (to do it), so both always agree.

export type FeePlanInfo = { id: number; name: string; start: string; end: string; amount: number };
/** A member's fee for one year. "OFF" = deactivated by an admin. */
export type FeeInfo = { status: "PAID" | "UNPAID" | "OFF"; amount: number };

export type FeeMatch =
  | { kind: "none" } // no membership fee is set for that date
  | { kind: "off" | "paid" | "settles" | "differs"; due: number };

/** The fee year an income date (yyyy-mm-dd) falls in. */
export function planOn(plans: FeePlanInfo[], date: string) {
  return plans.find((p) => p.start <= date && date <= p.end);
}

/**
 * paid: this year's fee is already recorded, so it must not be entered again;
 * settles: the amount is exactly the fee, so the member becomes Paid;
 * differs: another amount (a part payment, for example), so the fee stays Not Paid.
 */
export function feeMatch(plan: FeePlanInfo | undefined, fee: FeeInfo | undefined, amount: number): FeeMatch {
  if (!plan) return { kind: "none" };
  const due = fee?.amount ?? plan.amount;
  if (fee?.status === "OFF") return { kind: "off", due };
  if (fee?.status === "PAID") return { kind: "paid", due };
  return { kind: Math.round(amount * 100) === Math.round(due * 100) ? "settles" : "differs", due };
}

export const MEMBERSHIP_FEE_CATEGORY = "Membership Fee";
/** Income in this category always comes from a member. */
export const isMembershipFee = (category: string | undefined) => category?.trim().toLowerCase() === MEMBERSHIP_FEE_CATEGORY.toLowerCase();
