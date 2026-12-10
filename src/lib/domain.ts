// Pure business rules (unit tested in tests/domain.test.ts).
import { addDays, addMonths, monthStart, toNum } from "./format";

export type OrgStatus = "ACTIVE" | "EXPIRING" | "INACTIVE" | "UPCOMING";

export function orgStatus(
  org: { isActive: boolean; startDate: Date; endDate: Date },
  today: Date,
): OrgStatus {
  if (!org.isActive) return "INACTIVE";
  if (today < org.startDate) return "UPCOMING";
  if (today > org.endDate) return "INACTIVE";
  if (org.endDate <= addDays(today, 30)) return "EXPIRING";
  return "ACTIVE";
}

/** Whether admins/members of the org may sign in. */
export function orgAccessAllowed(org: { isActive: boolean; startDate: Date; endDate: Date }, today: Date) {
  const s = orgStatus(org, today);
  return s === "ACTIVE" || s === "EXPIRING";
}

/** All month-starts within the activation window (inclusive). */
export function billingMonths(start: Date, end: Date): Date[] {
  const out: Date[] = [];
  let m = monthStart(start);
  const last = monthStart(end);
  while (m <= last && out.length < 600) {
    out.push(m);
    m = addMonths(m, 1);
  }
  return out;
}

export type SubPayStatus = "PAID" | "PENDING" | "OVERDUE" | "NOT_BILLABLE";

export function subscriptionMonthStatus(
  month: Date,
  org: { startDate: Date; endDate: Date },
  paid: boolean,
  today: Date,
): SubPayStatus {
  if (paid) return "PAID";
  if (month < monthStart(org.startDate) || month > monthStart(org.endDate)) return "NOT_BILLABLE";
  return month < monthStart(today) ? "OVERDUE" : "PENDING";
}

/** Financial year containing `d`, starting on `startMonth` (1-12). */
export function fyRange(d: Date, startMonth = 4) {
  const y = d.getUTCMonth() + 1 >= startMonth ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  const start = new Date(Date.UTC(y, startMonth - 1, 1));
  const end = new Date(Date.UTC(y + 1, startMonth - 1, 0));
  const fmt = (x: Date) =>
    new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(x);
  return { start, end, label: `${fmt(start)} – ${fmt(end)}`, key: `${y}` };
}

export function fyFromKey(key: string | undefined, startMonth: number, today: Date) {
  const y = Number(key);
  if (!key || !Number.isInteger(y)) return fyRange(today, startMonth);
  return fyRange(new Date(Date.UTC(y, startMonth - 1, 1)), startMonth);
}

export type LedgerRow = {
  id: number;
  date: Date;
  type: "INCOME" | "EXPENSE";
  amount: number | string | { toString(): string };
  account: "BANK" | "CASH";
};

/** Running balance + bank/cash split from opening balances. Rows must be sorted by date asc. */
export function computeLedger<T extends LedgerRow>(rows: T[], opening: { bank: number; cash: number }) {
  let bank = opening.bank;
  let cash = opening.cash;
  let income = 0;
  let expense = 0;
  const withBalance = rows.map((r) => {
    const amt = toNum(r.amount);
    const sign = r.type === "INCOME" ? 1 : -1;
    if (r.account === "BANK") bank += sign * amt;
    else cash += sign * amt;
    if (r.type === "INCOME") income += amt;
    else expense += amt;
    return { ...r, balance: bank + cash };
  });
  return { rows: withBalance, totals: { income, expense, bank, cash, balance: bank + cash, opening: opening.bank + opening.cash } };
}

export function accountForMode(mode: string): "BANK" | "CASH" {
  return mode === "CASH" ? "CASH" : "BANK";
}

export type EventPhase = "OPEN" | "CLOSED" | "COMPLETED" | "UPCOMING";

export function eventPhase(
  e: { fromDate: Date; toDate: Date; regOpen: boolean; regStart?: Date | null; regEnd?: Date | null },
  today: Date,
): EventPhase {
  if (e.toDate < today) return "COMPLETED";
  if (!e.regOpen) return "CLOSED";
  if (e.regEnd && e.regEnd < today) return "CLOSED";
  if (e.regStart && e.regStart > today) return "UPCOMING";
  return "OPEN";
}

export function upiLink(p: { upiId: string; payee: string; amount: number; note: string }) {
  const q = new URLSearchParams({ pa: p.upiId, pn: p.payee, am: p.amount.toFixed(2), cu: "INR", tn: p.note });
  return `upi://pay?${q.toString()}`;
}
