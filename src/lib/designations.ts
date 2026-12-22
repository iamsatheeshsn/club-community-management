import { designationRows } from "@/lib/constants";
import { db } from "@/lib/db";
import { INCLUDE_DEACTIVATED } from "@/lib/deactivate";

export { DEFAULT_DESIGNATIONS } from "@/lib/constants";

/** The organization's designations in display order, creating the defaults the first time. */
export async function ensureDesignations(orgId: number) {
  const rows = await db.committeeDesignation.findMany({ where: { orgId }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
  // only the very first time: not when every designation has been deactivated
  if (rows.length || (await db.committeeDesignation.count({ where: { orgId, ...INCLUDE_DEACTIVATED } }))) return rows;
  const used = await db.committeeMember.findMany({ where: { committee: { orgId } }, select: { designation: true }, distinct: ["designation"] });
  await db.committeeDesignation.createMany({ data: designationRows(orgId, used.map((u) => u.designation)) });
  return db.committeeDesignation.findMany({ where: { orgId }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
}
