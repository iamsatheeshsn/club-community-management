import type { LucideIcon } from "lucide-react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Sparkline } from "./charts";
import { Card, IconTile, TONES, type Tone } from "./ui";

export function StatCard({ icon, tone, label, value, trend, trendLabel, spark }: { icon: LucideIcon; tone: Tone; label: string; value: string | number; trend?: number; trendLabel?: string; spark: number[] }) {
  const up = (trend ?? 0) >= 0;
  return (
    <Card className="overflow-hidden p-5 pb-3">
      <div className="flex items-start gap-4">
        <IconTile icon={icon} tone={tone} />
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted">{label}</p>
          <div className="flex items-baseline gap-2">
            <p className={`truncate font-extrabold text-ink ${String(value).length > 8 ? "text-xl" : "text-2xl"}`}>{value}</p>
            {trend !== undefined && (
              <span className={`flex items-center text-xs font-bold ${up ? "text-emerald-600" : "text-rose-600"}`}>
                {up ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
                {trendLabel ?? `${Math.abs(trend)}%`}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="mt-2">
        <Sparkline data={spark} color={TONES[tone].stroke} />
      </div>
    </Card>
  );
}
