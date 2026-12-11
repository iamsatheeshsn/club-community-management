import type { LucideIcon } from "lucide-react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Sparkline } from "./charts";
import { Card, IconTile, TONES, type Tone } from "./ui";
import { cn } from "@/lib/format";

export function StatCard({ icon, tone, label, value, trend, trendLabel, spark }: { icon: LucideIcon; tone: Tone; label: string; value: string | number; trend?: number; trendLabel?: string; spark: number[] }) {
  const up = (trend ?? 0) >= 0;
  const long = String(value).length > 9;
  return (
    <Card className="group relative overflow-hidden p-4 pb-2.5 transition duration-300 hover:-translate-y-0.5 hover:shadow-lift">
      <span className={cn("glow-orb -right-8 -top-8 h-28 w-28", TONES[tone].glow)} />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-muted">{label}</p>
          <p className={cn("mt-1 font-extrabold tracking-tight text-ink", long ? "text-lg" : "text-2xl")}>{value}</p>
        </div>
        <IconTile icon={icon} tone={tone} size="sm" />
      </div>
      <div className="relative mt-1 flex items-end gap-3">
        {trend !== undefined ? (
          <span className={cn("mb-1 inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold", up ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600")}>
            {up ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
            {trendLabel ?? `${Math.abs(trend)}%`}
          </span>
        ) : (
          <span className="mb-1 text-[11px] font-semibold text-muted">Live</span>
        )}
        <div className="min-w-0 flex-1">
          <Sparkline data={spark} color={TONES[tone].stroke} />
        </div>
      </div>
    </Card>
  );
}
