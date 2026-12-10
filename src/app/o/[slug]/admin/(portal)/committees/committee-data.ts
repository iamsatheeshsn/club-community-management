import "server-only";
import { db } from "@/lib/db";

export async function memberOptions(orgId: number) {
  const ms = await db.member.findMany({ where: { orgId, status: { in: ["ACTIVE", "PENDING"] } }, orderBy: { name: "asc" }, select: { id: true, name: true, membershipCode: true } });
  return ms.map((m) => ({ id: m.id, label: `${m.name} (${m.membershipCode})` }));
}
