import "server-only";
import { db } from "@/lib/db";

export async function audienceOptions(orgId: number) {
  const [cats, committees] = await Promise.all([
    db.memberCategory.findMany({ where: { orgId }, orderBy: { name: "asc" } }),
    db.committee.findMany({ where: { orgId, isActive: true }, orderBy: { name: "asc" } }),
  ]);
  return [
    { value: "ALL", label: "All Members" },
    ...cats.map((c) => ({ value: `CATEGORY:${c.id}`, label: `${c.name}s` })),
    ...committees.map((c) => ({ value: `COMMITTEE:${c.id}`, label: c.name })),
  ];
}

export function audienceLabel(opts: { value: string; label: string }[], type: string, ref: number | null) {
  const key = type === "ALL" ? "ALL" : `${type}:${ref}`;
  return opts.find((o) => o.value === key)?.label ?? "—";
}
