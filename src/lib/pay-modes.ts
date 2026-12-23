// The payment modes of a club (Settings › Master Data). Payments store the mode's code, so a mode can be renamed freely.
import "server-only";
import { cache } from "react";
import { payModeRows } from "@/lib/constants";
import { db } from "@/lib/db";
import { INCLUDE_DEACTIVATED } from "@/lib/deactivate";

/** Every mode of the club, deactivated ones too (old payments still show them). The defaults are added the first time. */
export const payModes = cache(async (orgId: number) => {
  const read = () => db.paymentMode.findMany({ where: { orgId, ...INCLUDE_DEACTIVATED }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
  const rows = await read();
  if (rows.length) return rows;
  await db.paymentMode.createMany({ data: payModeRows(orgId) }).catch(() => null); // someone else just added them
  return read();
});

/** What a form offers: the active modes, plus the one a record already has. */
export async function modeChoices(orgId: number, current?: string | null) {
  return (await payModes(orgId)).filter((m) => !m.deactivatedAt || m.code === current).map((m) => ({ code: m.code, name: m.name, account: m.account }));
}

/** Can this mode be saved? Active ones can; a deactivated one only on the record that already has it. */
export async function isModeAllowed(orgId: number, code: string, current?: string | null) {
  return (await modeChoices(orgId, current)).some((m) => m.code === code);
}

/** Where money paid this way is kept: Bank, or Money in Hand. */
export async function modeAccount(orgId: number, code: string) {
  return (await payModes(orgId)).find((m) => m.code === code)?.account ?? (code === "CASH" ? "CASH" : "BANK");
}

/** The mode of a UPI payment sent from the member app. */
export async function onlineMode(orgId: number) {
  const active = (await payModes(orgId)).filter((m) => !m.deactivatedAt);
  return (active.find((m) => m.code === "GPAY") ?? active.find((m) => m.code === "UPI"))?.code ?? "GPAY";
}
