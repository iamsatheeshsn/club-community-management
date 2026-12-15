import "server-only";
import { db } from "@/lib/db";

/** The most recently uploaded bank reconciliation statement: the source of "Total in Bank" on the Finance page. */
export function latestBankReconciliation(orgId: number) {
  return db.bankReconciliation.findFirst({ where: { orgId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
}
