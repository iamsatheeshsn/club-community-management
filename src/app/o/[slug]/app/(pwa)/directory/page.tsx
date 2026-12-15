import Link from "next/link";
import { Phone, Search } from "lucide-react";
import { MobileTitle } from "@/components/mobile-shell";
import { sp, Pagination, paginate } from "@/components/list-tools";
import { Avatar } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { fileUrl } from "@/lib/storage";

export const metadata = { title: "Directory" };

/** 9847400000 → 98474 00000 (10-digit Indian mobiles); anything else is shown as stored. */
function fmtPhone(v: string) {
  const d = v.replace(/[^0-9]/g, "");
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : v;
}

export default async function Directory({ params, searchParams }: PageProps<"/o/[slug]/app/directory">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org } = await requireMember(slug);
  const search = sp(q, "q") ?? "";
  const members = await db.member.findMany({
    where: {
      orgId: org.id,
      status: "ACTIVE",
      ...(search ? { OR: [{ name: { contains: search } }, { membershipCode: { contains: search } }, { locality: { contains: search } }, { bloodGroup: { equals: search } }, { mobile: { contains: search.replace(/[^0-9]/g, "") || search } }, { occupation: { contains: search } }] } : {}),
    },
    select: { id: true, name: true, membershipCode: true, photoFileId: true, mobile: true, locality: true, bloodGroup: true, occupation: true },
    orderBy: { name: "asc" },
    take: 200,
  });
  const pgMembers = paginate(members, q, 12);
  return (
    <>
      <MobileTitle title="Directory" subtitle={`${members.length} members`} back={`/o/${slug}/app`}>
        <form className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input name="q" defaultValue={search} placeholder="Search name, phone, ID, place, blood group…" className="h-9 w-full rounded-xl border-0 bg-white/95 pl-9 pr-3 text-[13px] text-ink shadow-inner focus:outline-none focus:ring-4 focus:ring-white/30" />
        </form>
      </MobileTitle>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line/50">
        {pgMembers.items.map((m) => (
          <li key={m.id} className="flex items-center gap-3 p-3">
            <Link href={`/o/${slug}/app/directory/${m.id}`} className="flex min-w-0 flex-1 items-center gap-3">
              <Avatar src={fileUrl(m.photoFileId)} name={m.name} size={44} />
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-navy-900">{m.name}</div>
                <div className="flex items-center gap-1 text-xs font-semibold text-brand-700">
                  <Phone className="h-3 w-3" /> {fmtPhone(m.mobile)}
                </div>
                <div className="truncate text-xs text-muted">{[m.membershipCode, m.locality, m.bloodGroup].filter(Boolean).join(" · ")}</div>
              </div>
            </Link>
            <a href={`tel:${m.mobile}`} className="rounded-full bg-emerald-50 p-2.5 text-emerald-600" aria-label={`Call ${m.name}`}>
              <Phone className="h-4 w-4" />
            </a>
          </li>
        ))}
      </ul>
      <Pagination compact base={`/o/${slug}/app/directory`} params={q} total={pgMembers.total} page={pgMembers.page} size={pgMembers.size} noun="members" />
    </>
  );
}
