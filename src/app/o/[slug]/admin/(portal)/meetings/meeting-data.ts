import "server-only";
import { db } from "@/lib/db";

export async function committeeOptions(orgId: number) {
  const cs = await db.committee.findMany({ where: { orgId }, orderBy: [{ isActive: "desc" }, { name: "asc" }], include: { _count: { select: { members: true } } } });
  return cs.map((c) => ({ id: c.id, name: c.isActive ? c.name : `${c.name} (inactive)`, count: c._count.members }));
}
