import Link from "next/link";
import { Phone, Search } from "lucide-react";
import { MobileTitle } from "@/components/mobile-shell";
import { sp } from "@/components/list-tools";
import { Avatar } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { fileUrl } from "@/lib/storage";

export const metadata = { title: "Directory" };

export default async function Directory({ params, searchParams }: PageProps<"/o/[slug]/app/directory">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org } = await requireMember(slug);
  const search = sp(q, "q") ?? "";
  const members = await db.member.findMany({
    where: {
      orgId: org.id,
      status: "ACTIVE",
      ...(search ? { OR: [{ name: { contains: search } }, { membershipCode: { contains: search } }, { locality: { contains: search } }, { bloodGroup: { equals: search } }, { occupation: { contains: search } }] } : {}),
    },
    select: { id: true, name: true, membershipCode: true, photoFileId: true, mobile: true, locality: true, bloodGroup: true, occupation: true },
    orderBy: { name: "asc" },
    take: 200,
  });
  return (
    <>
      <MobileTitle title="Member Directory" back={`/o/${slug}/app/more`} />
      <form className="relative mb-4">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input name="q" defaultValue={search} placeholder="Search name, ID, place, blood group…" className="h-11 w-full rounded-2xl border border-line bg-white pl-10 pr-3 text-sm focus:border-brand-500 focus:outline-none" />
      </form>
      <p className="mb-2 text-xs text-muted">{members.length} members</p>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line/50">
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-3 p-3">
            <Link href={`/o/${slug}/app/directory/${m.id}`} className="flex min-w-0 flex-1 items-center gap-3">
              <Avatar src={fileUrl(m.photoFileId)} name={m.name} size={44} />
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-navy-900">{m.name}</div>
                <div className="truncate text-xs text-muted">{[m.membershipCode, m.locality, m.bloodGroup].filter(Boolean).join(" · ")}</div>
              </div>
            </Link>
            <a href={`tel:${m.mobile}`} className="rounded-full bg-emerald-50 p-2.5 text-emerald-600" aria-label={`Call ${m.name}`}>
              <Phone className="h-4 w-4" />
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
