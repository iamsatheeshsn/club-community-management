import { Avatar } from "@/components/ui";
import { fileUrl } from "@/lib/storage";
import { cn } from "@/lib/format";

const FIT = 8; // two rows of four

/**
 * Members as photos with their full name below, kept short however many there are. `sideways` (member app): more than
 * eight become two rows to swipe. `down` (admin, for a mouse): a box that scrolls, printed in full.
 */
export function People({ list, label, ring, scroll }: { list: { id: number; member: { name: string; photoFileId: number | null } }[]; label: string; ring: string; scroll: "sideways" | "down" }) {
  const swipe = scroll === "sideways" && list.length > FIT;
  return (
    <>
      <ul
        aria-label={label}
        tabIndex={swipe || scroll === "down" ? 0 : undefined}
        className={cn(
          "grid gap-x-2 gap-y-3 pt-1",
          scroll === "down"
            ? "max-h-[18.5rem] grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] overflow-y-auto print:block print:[orphans:1] print:[widows:1] print:max-h-none print:overflow-visible"
            : swipe
              ? "-mx-4 snap-x scroll-px-4 auto-cols-[calc((100%-0.5rem)/3.6)] grid-flow-col grid-rows-2 overflow-x-auto overscroll-x-contain px-4 pb-2"
              : "grid-cols-4",
        )}
      >
        {list.map((i) => (
          <li key={i.id} className="flex min-w-0 snap-start flex-col items-center gap-1.5 text-center print:inline-flex print:w-[12.4%] print:px-1 print:py-1.5 print:align-top">
            <Avatar src={fileUrl(i.member.photoFileId)} name={i.member.name} size={52} className={ring} />
            <span className="w-full break-words text-[11px] font-medium leading-tight text-ink">{i.member.name.trim()}</span>
          </li>
        ))}
      </ul>
      {swipe && <p className="mt-1 text-center text-[11px] text-muted">Swipe sideways to see all {list.length}</p>}
    </>
  );
}
