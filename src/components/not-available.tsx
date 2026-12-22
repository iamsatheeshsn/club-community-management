"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SearchX } from "lucide-react";
import { MobileTitle } from "./mobile-shell";
import { Card, EmptyState, LinkButton } from "./ui";

/** Address part → what one item is called, and its list. */
const ITEM: Record<string, [one: string, list: string]> = {
  polls: ["poll", "Polls"],
  notices: ["notice", "Notices"],
  meetings: ["meeting", "Meetings"],
  events: ["event", "Events"],
  forums: ["discussion", "Discussions"],
  directory: ["member", "Directory"],
  members: ["member", "Members"],
  committees: ["committee", "Committees"],
  finance: ["entry", "Finance"],
  reports: ["report", "Reports"],
  organizations: ["organization", "Organizations"],
};
/** Admin lists with a "Show deactivated" switch. */
const CAN_REACTIVATE = new Set(["polls", "notices", "meetings", "events", "forums", "committees", "finance"]);

function useItem() {
  const parts = usePathname().split("/");
  const at = parts.findIndex((p) => p in ITEM);
  if (at < 0) return null;
  const [one, list] = ITEM[parts[at]];
  return { key: parts[at], one, list, href: parts.slice(0, at + 1).join("/") };
}

/** Member app: shown in place of an item that was deactivated, closed to this member or never existed. */
export function NotAvailable() {
  const path = usePathname();
  const item = useItem();
  const home = path.match(/^\/o\/[^/]+\/app/)?.[0] ?? "/";
  const back = item?.href ?? home;
  return (
    <>
      <MobileTitle title="Not available" back={back} />
      <div role="status" className="flex flex-col items-center gap-2 rounded-2xl bg-white p-8 text-center shadow-card ring-1 ring-line/50">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-600">
          <SearchX className="h-6 w-6" />
        </span>
        <p className="font-bold text-navy-900">This {item?.one ?? "page"} is no longer available</p>
        <p className="text-sm text-muted">{item?.key === "polls" ? "The club has closed or removed it, so voting is no longer possible." : "The club may have removed it or changed who can see it."}</p>
        <Link href={back} replace className="mt-2 rounded-full bg-gradient-to-r from-brand-600 to-violet-600 px-5 py-2 text-sm font-bold text-white shadow-md shadow-brand-500/30 transition active:scale-95">
          {item ? `See all ${item.list}` : "Go to Home"}
        </Link>
      </div>
    </>
  );
}

/** Admin portals: the same. */
export function AdminNotAvailable() {
  const item = useItem();
  return (
    <Card>
      <EmptyState
        icon={SearchX}
        title={`This ${item?.one ?? "page"} is no longer available`}
        text={item && CAN_REACTIVATE.has(item.key) ? "It may have been deactivated by someone else. You can find it under “Show deactivated” in the list and reactivate it there." : "It may have been removed, or the link is wrong."}
        action={item && <LinkButton href={item.href}>Back to {item.list}</LinkButton>}
      />
    </Card>
  );
}
