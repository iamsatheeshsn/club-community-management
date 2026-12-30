import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn, initials } from "@/lib/format";
import { thumbUrl } from "@/lib/image-rules";

/* ───────── buttons ───────── */
const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-100 disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap";
const btnVariants = {
  primary:
    "bg-linear-to-b from-brand-500 to-brand-700 text-white shadow-md shadow-brand-600/25 ring-1 ring-inset ring-white/15 hover:-translate-y-px hover:shadow-lg hover:shadow-brand-600/30",
  outline: "border border-line bg-white text-ink shadow-sm hover:border-brand-200 hover:bg-brand-50/60 hover:text-brand-700",
  ghost: "text-muted hover:bg-slate-100 hover:text-ink",
  danger: "bg-linear-to-b from-rose-500 to-rose-600 text-white shadow-md shadow-rose-600/20 hover:-translate-y-px",
  success: "bg-linear-to-b from-emerald-400 to-emerald-600 text-white shadow-md shadow-emerald-600/20 hover:-translate-y-px",
  soft: "bg-brand-50 text-brand-700 hover:bg-brand-100",
} as const;
const btnSizes = { sm: "h-7 px-2.5 text-xs gap-1.5", md: "h-9 px-3.5", lg: "h-10 px-4" } as const;
export type BtnVariant = keyof typeof btnVariants;

export function buttonClass(variant: BtnVariant = "primary", size: keyof typeof btnSizes = "md", extra?: string) {
  return cn(btnBase, `btn-${variant}`, btnVariants[variant], btnSizes[size], extra);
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
  "w-full rounded-xl border border-line bg-white px-3 text-sm text-ink shadow-[inset_0_1px_2px_rgba(15,27,61,0.04)] transition placeholder:text-slate-400 hover:border-slate-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 disabled:bg-slate-50 disabled:text-slate-500";

export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input className={cn(control, "h-9", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return (
    <select className={cn(control, "h-9 pr-8", className)} {...rest}>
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
  optional,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  /** Says "(optional)" after the label, for fields people may think they have to fill in. */
  optional?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("block space-y-1", error && "has-error", className)}>
      <span className="text-xs font-semibold text-ink">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
        {optional && <span className="font-normal text-muted"> (optional)</span>}
      </span>
      {children}
      {hint && !error && <span className="block text-xs text-muted">{hint}</span>}
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </label>
  );
}

/* ───────── layout ───────── */
export function Card({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cn("rounded-2xl border border-line/70 bg-white shadow-card", className)} {...rest} />;
}

export function CardHeader({ title, action, className }: { title: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex break-after-avoid items-center justify-between gap-3 px-4 pt-4", className)}>
      <h2 className="flex items-center gap-2 text-sm font-bold tracking-tight text-ink">
        <span className="h-4 w-1 rounded-full bg-linear-to-b from-brand-500 to-violet-500" />
        {title}
      </h2>
      {action}
    </div>
  );
}

export function SectionTitle({ icon: Icon, children }: { icon?: LucideIcon; children: ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-2 border-b border-line pb-2">
      {Icon && (
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
          <Icon className="h-4 w-4" />
        </span>
      )}
      <h3 className="text-sm font-bold text-ink">{children}</h3>
    </div>
  );
}

/**
 * Page hero: one compact themed band holding the back link, title, subtitle, action buttons
 * and optional extra content (tabs, chips). Colours come from the portal theme (--hero-*).
 */
export function PageHeader({
  title,
  subtitle,
  actions,
  back,
  icon: Icon,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
  icon?: LucideIcon;
  children?: ReactNode;
}) {
  return (
    <div className="hero-band mb-4 rounded-2xl px-4 py-3.5 sm:px-5">
      <span className="glow-orb -right-10 -top-16 h-40 w-40 bg-white/15" />
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {Icon && (
            <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-inset ring-white/25 backdrop-blur sm:flex">
              <Icon className="h-5 w-5" />
            </span>
          )}
          <div className="min-w-0">
            {back && (
              <Link href={back.href} className="mb-1 inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white ring-1 ring-inset ring-white/20 transition hover:bg-white/25">
                ← {back.label}
              </Link>
            )}
            <h1 className="truncate text-lg font-extrabold tracking-tight sm:text-xl">{title}</h1>
            {subtitle && <p className="mt-0.5 text-xs text-white/75">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="no-print relative mt-3">{children}</div>}
    </div>
  );
}

/* ───────── icon tile / stat ───────── */
export const TONES = {
  violet: { tile: "bg-linear-to-br from-violet-500 to-indigo-500 text-white shadow-violet-500/30", soft: "bg-violet-50 text-violet-600 ring-1 ring-inset ring-violet-100", stroke: "#7c5cf5", bar: "from-violet-500 to-indigo-500", glow: "bg-violet-400/20" },
  green: { tile: "bg-linear-to-br from-emerald-400 to-green-500 text-white shadow-emerald-500/30", soft: "bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-100", stroke: "#10b981", bar: "from-emerald-400 to-green-500", glow: "bg-emerald-400/20" },
  amber: { tile: "bg-linear-to-br from-amber-400 to-orange-500 text-white shadow-orange-500/30", soft: "bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-100", stroke: "#f59e0b", bar: "from-amber-400 to-orange-500", glow: "bg-amber-400/20" },
  sky: { tile: "bg-linear-to-br from-sky-400 to-blue-500 text-white shadow-sky-500/30", soft: "bg-sky-50 text-sky-600 ring-1 ring-inset ring-sky-100", stroke: "#0ea5e9", bar: "from-sky-400 to-blue-500", glow: "bg-sky-400/20" },
  rose: { tile: "bg-linear-to-br from-rose-400 to-pink-500 text-white shadow-rose-500/30", soft: "bg-rose-50 text-rose-600 ring-1 ring-inset ring-rose-100", stroke: "#f43f5e", bar: "from-rose-400 to-pink-500", glow: "bg-rose-400/20" },
  blue: { tile: "bg-linear-to-br from-brand-500 to-brand-700 text-white shadow-brand-500/30", soft: "bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100", stroke: "#2557e8", bar: "from-brand-500 to-brand-700", glow: "bg-brand-400/20" },
  slate: { tile: "bg-linear-to-br from-slate-400 to-slate-500 text-white shadow-slate-500/30", soft: "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200", stroke: "#64748b", bar: "from-slate-400 to-slate-500", glow: "bg-slate-400/20" },
} as const;
export type Tone = keyof typeof TONES;

export function IconTile({ icon: Icon, tone = "blue", size = "md", soft }: { icon: LucideIcon; tone?: Tone; size?: "sm" | "md" | "lg"; soft?: boolean }) {
  const s = size === "sm" ? "h-8 w-8 rounded-lg" : size === "lg" ? "h-12 w-12 rounded-2xl" : "h-10 w-10 rounded-xl";
  const i = size === "sm" ? "h-4 w-4" : size === "lg" ? "h-6 w-6" : "h-5 w-5";
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center", s, soft ? TONES[tone].soft : cn("shadow-lg", TONES[tone].tile))}>
      <Icon className={i} />
    </span>
  );
}

export function MiniStat({ icon, tone, label, value, sub }: { icon: LucideIcon; tone: Tone; label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <Card className="group relative overflow-hidden p-3.5 transition duration-300 hover:-translate-y-0.5 hover:shadow-lift">
      <span className={cn("absolute inset-x-0 top-0 h-1 bg-linear-to-r", TONES[tone].bar)} />
      <span className={cn("glow-orb -right-6 -top-6 h-20 w-20", TONES[tone].glow)} />
      <div className="relative flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
        <IconTile icon={icon} tone={tone} size="sm" />
      </div>
      <p className={cn("relative mt-1 font-extrabold tracking-tight text-ink", typeof value === "string" && value.length > 11 ? "text-base" : "text-xl")}>{value}</p>
      {sub && <p className="relative mt-0.5 text-xs text-muted">{sub}</p>}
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
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", pillTones[tone], className)}>
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-70" />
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
  LIVE: ["green", "Live"],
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

export function Avatar({ src, name, size = 36, className, eager }: { src?: string | null; name: string; size?: number; className?: string; /** load even while hidden (print-only lists) */ eager?: boolean }) {
  const style = { width: size, height: size };
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={thumbUrl(src, size)} alt={name} loading={eager ? "eager" : "lazy"} decoding="async" style={style} className={cn("shrink-0 rounded-full object-cover ring-2 ring-white", className)} />;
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
      <table className="data-table w-full min-w-[720px] border-separate border-spacing-0 text-sm [&_tbody_tr]:transition-colors [&_tbody_tr:hover_td]:bg-brand-50/40">{children}</table>
    </div>
  );
}
export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <th className={cn(children === "Actions" && "col-actions", "border-b border-line bg-linear-to-b from-slate-50 to-slate-50/40 px-3.5 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500 first:rounded-tl-xl last:rounded-tr-xl", className)}>
      {children}
    </th>
  );
}
export function Td({ children, className, colSpan }: { children?: ReactNode; className?: string; colSpan?: number }) {
  return (
    <td colSpan={colSpan} className={cn("border-b border-line/70 px-3.5 py-2 align-middle text-ink", className)}>
      {children}
    </td>
  );
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <span className="relative">
        <span className="glow-orb inset-0 bg-brand-300/40" />
        <IconTile icon={Icon} tone="blue" size="lg" />
      </span>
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
  return <div className={cn("rounded-xl border px-3.5 py-2.5 text-[13px]", t)}>{children}</div>;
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
