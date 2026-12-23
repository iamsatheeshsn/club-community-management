import { describe, expect, it } from "vitest";
import { billingMonths, computeLedger, eventPhase, fyFromKey, fyRange, orgAccessAllowed, orgStatus, subscriptionMonthStatus, upiLink } from "@/lib/domain";
import { payModeLabel, payModeRows } from "@/lib/constants";
import { can, normalizePermissions, permissionSummary } from "@/lib/permissions";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("orgStatus / access", () => {
  const org = { isActive: true, startDate: d("2026-01-01"), endDate: d("2026-12-31") };
  it("is active well before the end date", () => expect(orgStatus(org, d("2026-06-01"))).toBe("ACTIVE"));
  it("is expiring within 30 days of the end", () => expect(orgStatus(org, d("2026-12-10"))).toBe("EXPIRING"));
  it("is inactive after the end date", () => expect(orgStatus(org, d("2027-01-01"))).toBe("INACTIVE"));
  it("is upcoming before the start date", () => expect(orgStatus(org, d("2025-12-31"))).toBe("UPCOMING"));
  it("is inactive when deactivated", () => expect(orgStatus({ ...org, isActive: false }, d("2026-06-01"))).toBe("INACTIVE"));
  it("blocks login only when inactive or not started", () => {
    expect(orgAccessAllowed(org, d("2026-12-10"))).toBe(true);
    expect(orgAccessAllowed(org, d("2027-01-02"))).toBe(false);
    expect(orgAccessAllowed({ ...org, isActive: false }, d("2026-06-01"))).toBe(false);
  });
});

describe("subscription months", () => {
  const org = { startDate: d("2026-03-15"), endDate: d("2026-06-10") };
  it("lists every month in the window", () => expect(billingMonths(org.startDate, org.endDate).map((m) => m.toISOString().slice(0, 7))).toEqual(["2026-03", "2026-04", "2026-05", "2026-06"]));
  it("marks past unpaid months overdue and current pending", () => {
    const today = d("2026-05-20");
    expect(subscriptionMonthStatus(d("2026-04-01"), org, false, today)).toBe("OVERDUE");
    expect(subscriptionMonthStatus(d("2026-05-01"), org, false, today)).toBe("PENDING");
    expect(subscriptionMonthStatus(d("2026-04-01"), org, true, today)).toBe("PAID");
    expect(subscriptionMonthStatus(d("2026-08-01"), org, false, today)).toBe("NOT_BILLABLE");
  });
});

describe("financial year", () => {
  it("April FY: March belongs to previous year", () => {
    const fy = fyRange(d("2027-03-31"), 4);
    expect(fy.start.toISOString().slice(0, 10)).toBe("2026-04-01");
    expect(fy.end.toISOString().slice(0, 10)).toBe("2027-03-31");
    expect(fy.key).toBe("2026");
  });
  it("January FY equals calendar year", () => {
    const fy = fyRange(d("2026-07-15"), 1);
    expect(fy.start.toISOString().slice(0, 10)).toBe("2026-01-01");
    expect(fy.end.toISOString().slice(0, 10)).toBe("2026-12-31");
  });
  it("parses keys and falls back to the current FY", () => {
    expect(fyFromKey("2024", 4, d("2026-12-10")).start.toISOString().slice(0, 10)).toBe("2024-04-01");
    expect(fyFromKey("bad", 4, d("2026-12-10")).key).toBe("2026");
  });
});

describe("ledger", () => {
  it("keeps a running balance with bank/cash split", () => {
    const rows = [
      { id: 1, date: d("2026-04-02"), type: "INCOME" as const, amount: "1000.50", account: "BANK" as const },
      { id: 2, date: d("2026-04-03"), type: "EXPENSE" as const, amount: 200, account: "CASH" as const },
      { id: 3, date: d("2026-04-04"), type: "INCOME" as const, amount: 300, account: "CASH" as const },
    ];
    const l = computeLedger(rows, { bank: 5000, cash: 500 });
    expect(l.rows.map((r) => r.balance)).toEqual([6500.5, 6300.5, 6600.5]);
    expect(l.totals).toEqual({ income: 1300.5, expense: 200, bank: 6000.5, cash: 600, balance: 6600.5, opening: 5500 });
  });
  it("starts a club with payment modes that keep cash in hand and everything else in the bank", () => {
    expect(payModeRows(1).filter((m) => m.account === "CASH").map((m) => m.code)).toEqual(["CASH"]);
    expect(payModeRows(1).map((m) => m.name)).toEqual(["Cash", "UPI", "GPay", "Bank Transfer", "Cheque"]);
  });
  it("shows the club's own name of a payment mode", () => {
    expect(payModeLabel("GPAY", [{ code: "GPAY", name: "Google Pay" }])).toBe("Google Pay");
    expect(payModeLabel(null, [])).toBe("—");
  });
});

describe("events", () => {
  const base = { fromDate: d("2026-12-20"), toDate: d("2026-12-21"), regOpen: true, regStart: d("2026-12-01"), regEnd: d("2026-12-18") };
  it("computes the registration phase", () => {
    expect(eventPhase(base, d("2026-12-10"))).toBe("OPEN");
    expect(eventPhase(base, d("2026-11-30"))).toBe("UPCOMING");
    expect(eventPhase(base, d("2026-12-19"))).toBe("CLOSED");
    expect(eventPhase({ ...base, regOpen: false }, d("2026-12-10"))).toBe("CLOSED");
    expect(eventPhase(base, d("2026-12-22"))).toBe("COMPLETED");
  });
  it("builds a UPI deep link", () => {
    const u = new URL(upiLink({ upiId: "club@upi", payee: "Club & Co", amount: 300, note: "EVT1 DEM001" }).replace("upi://", "https://x/"));
    expect(u.searchParams.get("pa")).toBe("club@upi");
    expect(u.searchParams.get("am")).toBe("300.00");
    expect(u.searchParams.get("pn")).toBe("Club & Co");
  });
});

describe("permissions", () => {
  it("gives full access to administrators (null set)", () => {
    expect(can(null, "users:delete")).toBe(true);
    expect(can(null, "finance:create")).toBe(true);
  });

  it("checks each feature and action separately", () => {
    const p = normalizePermissions({ finance: ["view", "create"], notices: ["view"] });
    expect(can(p, "finance:create")).toBe(true);
    expect(can(p, "finance:delete")).toBe(false);
    expect(can(p, "notices:view")).toBe(true);
    expect(can(p, "notices:edit")).toBe(false);
    expect(can(p, "members:view")).toBe(false);
  });

  it("adds view to create / edit / delete and drops unknown entries", () => {
    const p = normalizePermissions({ members: ["edit"], reports: ["view", "delete"], bogus: ["view"], events: "view" });
    expect(p).toEqual({ members: ["view", "edit"], reports: ["view"] });
    expect(normalizePermissions("nonsense")).toEqual({});
    expect(normalizePermissions(null)).toBeNull();
  });

  it("summarises access for the users list", () => {
    expect(permissionSummary(null)).toBe("Full access");
    expect(permissionSummary({})).toBe("No access");
    expect(permissionSummary({ members: ["view"], fees: ["view"] })).toBe("View only · 2 features");
    expect(permissionSummary({ members: ["view", "edit"], fees: ["view"] })).toBe("Manages Members · 1 view-only");
    expect(permissionSummary({ members: ["view", "edit"], fees: ["view", "create"], events: ["view", "delete"] })).toBe("Manages Members, Membership Fees +1");
  });
});
