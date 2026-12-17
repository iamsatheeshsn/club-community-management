import "server-only";
import { db } from "@/lib/db";

export async function memberOptions(orgId: number) {
  const ms = await db.member.findMany({ where: { orgId, status: { in: ["ACTIVE", "PENDING"] } }, orderBy: { name: "asc" }, select: { id: true, name: true, membershipCode: true } });
  return ms.map((m) => ({ id: m.id, label: `${m.name} (${m.membershipCode})` }));
}

/** Office-bearers first (Patron, President, Chair, Convener…), then everyone else in the order they were added. */
export function designationRank(d: string) {
  const s = d.toLowerCase();
  if (/patron/.test(s)) return 0;
  if (/(^|\s)(president|chair|chairman|chairperson|convener|convenor|captain|head|lead|chief)/.test(s) && !/vice|deputy|joint|asst|assistant/.test(s)) return 1;
  if (/vice|deputy/.test(s)) return 2;
  if (/secretary/.test(s)) return /joint|asst|assistant/.test(s) ? 4 : 3;
  if (/treasurer/.test(s)) return 5;
  if (/coordinator|co-ordinator/.test(s)) return 6;
  return 9;
}
