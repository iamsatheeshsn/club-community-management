import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn, initials } from "@/lib/format";

/* ───────── buttons ───────── */
const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap";
const btnVariants = {
  primary: "bg-brand-600 text-white hover:bg-brand-700 shadow-sm shadow-brand-600/20",
  outline: "border border-brand-200 bg-white text-brand-700 hover:bg-brand-50",
  ghost: "text-muted hover:bg-slate-100",
  danger: "bg-rose-600 text-white hover:bg-rose-700",
  success: "bg-emerald-500 text-white hover:bg-emerald-600",
  soft: "bg-brand-50 text-brand-700 hover:bg-brand-100",
} as const;
const btnSizes = { sm: "h-8 px-3 text-xs", md: "h-10 px-4", lg: "h-11 px-5" } as const;
export type BtnVariant = keyof typeof btnVariants;

export function buttonClass(variant: BtnVariant = "primary", size: keyof typeof btnSizes = "md", extra?: string) {
  return cn(btnBase, btnVariants[variant], btnSizes[size], extra);
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...rest
}: ComponentProps<"button"> & { variant?: BtnVariant; size?: keyof typeof btnSizes }) {
  return <button className={buttonClass(variant, size, className)} {...rest} />;
}

export function LinkButton({
  variant = "primary",
  size = "md",
  className,
  ...rest
}: ComponentProps<typeof Link> & { variant?: BtnVariant; size?: keyof typeof btnSizes }) {
  return <Link className={buttonClass(variant, size, className)} {...rest} />;
}

/* ───────── form controls ───────── */
const control =
  "w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 disabled:bg-slate-50 disabled:text-slate-500";

export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input className={cn(control, "h-10", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return (
    <select className={cn(control, "h-10 pr-8", className)} {...rest}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea className={cn(control, "min-h-[84px] py-2.5", className)} {...rest} />;
}

export function Field({
  label,
  required,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className="text-[13px] font-semibold text-ink">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </span>
      {children}
      {hint && !error && <span className="block text-xs text-muted">{hint}</span>}
      {error && <span className="block text-xs font-medium text-rose-600">{error}</span>}
    </label>
  );
}

/* ───────── layout ───────── */
export function Card({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cn("rounded-2xl border border-line/70 bg-white shadow-[0_2px_12px_rgba(15,27,61,0.05)]", className)} {...rest} />;
}

export function CardHeader({ title, action, className }: { title: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 px-5 pt-5", className)}>
      <h2 className="text-base font-bold text-ink">{title}</h2>
      {action}
    </div>
  );
}

export function SectionTitle({ icon: Icon, children }: { icon?: LucideIcon; children: ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-2 border-b border-line pb-2">
      {Icon && <Icon className="h-4.5 w-4.5 text-brand-600" />}
      <h3 className="text-sm font-bold text-ink">{children}</h3>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
  back,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {back && (
          <Link href={back.href} className="mb-1 inline-block text-xs font-semibold text-brand-600 hover:underline">
            ← {back.label}
          </Link>
        )}
        <h1 className="text-2xl font-bold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ───────── icon tile / stat ───────── */
export const TONES = {
  violet: { tile: "bg-gradient-to-br from-violet-500 to-indigo-500 text-white", soft: "bg-violet-50 text-violet-600", stroke: "#7c5cf5" },
  green: { tile: "bg-gradient-to-br from-emerald-400 to-green-500 text-white", soft: "bg-emerald-50 text-emerald-600", stroke: "#10b981" },
  amber: { tile: "bg-gradient-to-br from-amber-400 to-orange-500 text-white", soft: "bg-amber-50 text-amber-600", stroke: "#f59e0b" },
  sky: { tile: "bg-gradient-to-br from-sky-400 to-blue-500 text-white", soft: "bg-sky-50 text-sky-600", stroke: "#0ea5e9" },
  rose: { tile: "bg-gradient-to-br from-rose-400 to-pink-500 text-white", soft: "bg-rose-50 text-rose-600", stroke: "#f43f5e" },
  blue: { tile: "bg-gradient-to-br from-brand-500 to-brand-700 text-white", soft: "bg-brand-50 text-brand-600", stroke: "#2557e8" },
  slate: { tile: "bg-gradient-to-br from-slate-400 to-slate-500 text-white", soft: "bg-slate-100 text-slate-600", stroke: "#64748b" },
} as const;
export type Tone = keyof typeof TONES;

export function IconTile({ icon: Icon, tone = "blue", size = "md", soft }: { icon: LucideIcon; tone?: Tone; size?: "sm" | "md" | "lg"; soft?: boolean }) {
  const s = size === "sm" ? "h-9 w-9 rounded-xl" : size === "lg" ? "h-14 w-14 rounded-2xl" : "h-12 w-12 rounded-2xl";
  const i = size === "sm" ? "h-4.5 w-4.5" : size === "lg" ? "h-7 w-7" : "h-6 w-6";
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center shadow-sm", s, soft ? TONES[tone].soft : TONES[tone].tile)}>
      <Icon className={i} />
    </span>
  );
}

export function MiniStat({ icon, tone, label, value, sub }: { icon: LucideIcon; tone: Tone; label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <Card className="flex items-center gap-4 p-4">
      <IconTile icon={icon} tone={tone} />
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted">{label}</p>
        <p className={cn("truncate font-bold text-ink", typeof value === "string" && value.length > 10 ? "text-lg" : "text-xl")}>{value}</p>
        {sub && <p className="text-xs text-muted">{sub}</p>}
      </div>
    </Card>
  );
}

/* ───────── pills / avatar ───────── */
const pillTones = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  red: "bg-rose-50 text-rose-700 ring-rose-200",
  blue: "bg-brand-50 text-brand-700 ring-brand-200",
  slate: "bg-slate-100 text-slate-600 ring-slate-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
} as const;
export type PillTone = keyof typeof pillTones;

export function Pill({ tone = "slate", children, className }: { tone?: PillTone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", pillTones[tone], className)}>
      {children}
    </span>
  );
}

const STATUS_TONE: Record<string, [PillTone, string]> = {
  ACTIVE: ["green", "Active"],
  EXPIRING: ["amber", "Expiring Soon"],
  INACTIVE: ["red", "Inactive"],
  UPCOMING: ["blue", "Upcoming"],
  EXPIRED: ["red", "Expired"],
  PENDING: ["amber", "Pending"],
  PAID: ["green", "Paid"],
  OVERDUE: ["red", "Overdue"],
  UNPAID: ["red", "Not Paid"],
  PENDING_VERIFICATION: ["amber", "Verify"],
  NOT_BILLABLE: ["slate", "—"],
  DRAFT: ["slate", "Draft"],
  PUBLISHED: ["green", "Published"],
  ARCHIVED: ["slate", "Expired"],
  HIGH: ["red", "High"],
  MEDIUM: ["amber", "Medium"],
  LOW: ["blue", "Low"],
  SCHEDULED: ["amber", "Scheduled"],
  COMPLETED: ["green", "Completed"],
  CANCELLED: ["red", "Cancelled"],
  OPEN: ["green", "Open"],
  CLOSED: ["slate", "Closed"],
  ACCEPTED: ["green", "Accepted"],
  REJECTED: ["red", "Rejected"],
  TENTATIVE: ["amber", "Tentative"],
  INCOME: ["green", "Income"],
  EXPENSE: ["red", "Expense"],
};

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const [tone, text] = STATUS_TONE[status] ?? ["slate", status];
  return <Pill tone={tone}>{label ?? text}</Pill>;
}

export function Avatar({ src, name, size = 36, className }: { src?: string | null; name: string; size?: number; className?: string }) {
  const style = { width: size, height: size };
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={name} style={style} className={cn("shrink-0 rounded-full object-cover ring-2 ring-white", className)} />;
  }
  const palette = ["bg-violet-100 text-violet-700", "bg-sky-100 text-sky-700", "bg-emerald-100 text-emerald-700", "bg-amber-100 text-amber-700", "bg-rose-100 text-rose-700"];
  const p = palette[name.length % palette.length];
  return (
    <span style={{ ...style, fontSize: size * 0.36 }} className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-bold ring-2 ring-white", p, className)}>
      {initials(name)}
    </span>
  );
}

/* ───────── tables ───────── */
export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("thin-scroll overflow-x-auto", className)}>
      <table className="w-full min-w-[720px] border-separate border-spacing-0 text-sm">{children}</table>
    </div>
  );
}
export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <th className={cn("border-b border-line bg-slate-50/70 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted first:rounded-tl-xl last:rounded-tr-xl", className)}>
      {children}
    </th>
  );
}
export function Td({ children, className, colSpan }: { children?: ReactNode; className?: string; colSpan?: number }) {
  return (
    <td colSpan={colSpan} className={cn("border-b border-line/70 px-4 py-3 align-middle text-ink", className)}>
      {children}
    </td>
  );
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <IconTile icon={Icon} tone="blue" soft size="lg" />
      <p className="mt-2 font-semibold text-ink">{title}</p>
      {text && <p className="max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "blue", children }: { tone?: "blue" | "red" | "amber" | "green"; children: ReactNode }) {
  const t = {
    blue: "bg-brand-50 text-brand-800 border-brand-100",
    red: "bg-rose-50 text-rose-700 border-rose-100",
    amber: "bg-amber-50 text-amber-800 border-amber-100",
    green: "bg-emerald-50 text-emerald-700 border-emerald-100",
  }[tone];
  return <div className={cn("rounded-xl border px-4 py-3 text-sm", t)}>{children}</div>;
}

export function DL({ items, cols = 2 }: { items: [string, ReactNode][]; cols?: 1 | 2 | 3 }) {
  const c = cols === 1 ? "" : cols === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3";
  return (
    <dl className={cn("grid grid-cols-1 gap-x-8 gap-y-3", c)}>
      {items.map(([k, v]) => (
        <div key={k} className="flex flex-col border-b border-line/60 pb-2">
          <dt className="text-xs font-medium text-muted">{k}</dt>
          <dd className="text-sm font-semibold text-ink">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
