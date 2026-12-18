import { Fragment } from "react";
import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/format";
import { thumbUrl } from "@/lib/image-rules";
import { fileUrl } from "@/lib/storage";

/** Up to four photos laid out as a collage. Each opens the full picture, unless `inLink` (the grid sits inside a
 *  link to the discussion, and links cannot be nested). */
export function PhotoGrid({ ids, className, small, inLink }: { ids: number[]; className?: string; small?: boolean; inLink?: boolean }) {
  if (!ids.length) return null;
  const shown = ids.slice(0, 4);
  const layout = shown.length === 1 ? "grid-cols-1" : "grid-cols-2";
  return (
    <div className={cn("grid gap-1 overflow-hidden rounded-2xl", layout, className)}>
      {shown.map((id, i) => {
        const url = fileUrl(id)!;
        const tall = shown.length === 3 && i === 0;
        const Tile = inLink ? "span" : "a";
        const link = inLink ? {} : { href: url, target: "_blank", rel: "noreferrer" };
        return (
          <Tile key={id} {...link} className={cn("relative block overflow-hidden bg-slate-100", tall && "row-span-2", shown.length === 1 ? (small ? "aspect-[16/9]" : "aspect-[16/10]") : tall ? "h-full" : "aspect-square")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thumbUrl(url, shown.length === 1 ? (small ? 300 : 560) : small ? 160 : 280, "width")} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-300 hover:scale-105" />
          </Tile>
        );
      })}
    </div>
  );
}

const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g;

/** Plain post text: keeps line breaks and turns web addresses into links. */
export function PostText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(URL_RE);
  return (
    <p className={cn("whitespace-pre-wrap [overflow-wrap:anywhere]", className)}>
      {parts.map((p, i) =>
        i % 2 ? (
          <a key={i} href={p} target="_blank" rel="noreferrer nofollow" className="font-medium text-brand-700 underline decoration-brand-200 underline-offset-2">
            {p}
          </a>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </p>
  );
}

export function AdminTag() {
  return (
    <span className="inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-brand-600 to-violet-600 px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-white">
      <ShieldCheck className="h-2.5 w-2.5" /> Admin
    </span>
  );
}
