/** Red number on the top-right corner of an icon (its parent must be `relative`). Nothing at zero. */
export function CountBadge({ count }: { count: number }) {
  if (count < 1) return null;
  return (
    <span aria-hidden className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-pink-500 px-1 text-[10px] font-bold leading-none tabular-nums text-white ring-2 ring-white">
      {count > 99 ? "99+" : count}
    </span>
  );
}
