"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function Sparkline({ data, color }: { data: number[]; color: string }) {
  const rows = data.map((v, i) => ({ i, v }));
  const id = `sg-${color.replace("#", "")}`;
  return (
    <div className="h-10 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area type="monotone" dataKey="v" stroke={color} strokeWidth={2} fill={`url(#${id})`} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Donut({ data, total, label }: { data: { name: string; value: number; color: string }[]; total: number; label: string }) {
  return (
    <div className="relative h-44 w-44 shrink-0">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data.length && total ? data : [{ name: "none", value: 1, color: "#e2e8f0" }]} dataKey="value" innerRadius={60} outerRadius={80} paddingAngle={2} cornerRadius={6} startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false}>
            {(data.length && total ? data : [{ color: "#e2e8f0" }]).map((d, i) => (
              <Cell key={i} fill={d.color} />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-extrabold text-ink">{total.toLocaleString("en-IN")}</span>
        <span className="text-xs text-muted">{label}</span>
      </div>
    </div>
  );
}

const TOOLTIP = { borderRadius: 12, border: "1px solid #e6ebf5", boxShadow: "0 12px 32px -12px rgba(15,27,61,0.25)", fontSize: 12 };

const inrShort = (v: number) => (v >= 100000 ? `${(v / 100000).toFixed(1)}L` : v >= 1000 ? `${Math.round(v / 1000)}K` : String(v));

export function IncomeExpenseBars({ data }: { data: { month: string; income: number; expense: number }[] }) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} barGap={4} margin={{ top: 10, right: 8, left: -8, bottom: 0 }}>
          <defs>
            <linearGradient id="bar-income" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#0d9488" />
            </linearGradient>
            <linearGradient id="bar-expense" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6690fb" />
              <stop offset="100%" stopColor="#4f46e5" />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#eef2f8" strokeDasharray="4 4" />
          <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64708a" }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64708a" }} tickFormatter={inrShort} />
          <Tooltip formatter={(v) => `₹${Number(v).toLocaleString("en-IN")}`} cursor={{ fill: "#f1f5fb" }} contentStyle={TOOLTIP} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="income" name="Income" fill="url(#bar-income)" radius={[8, 8, 2, 2]} maxBarSize={22} isAnimationActive={false} />
          <Bar dataKey="expense" name="Expenses" fill="url(#bar-expense)" radius={[8, 8, 2, 2]} maxBarSize={22} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SimpleBars({ data, color = "#3b6ff5", name = "Amount" }: { data: { label: string; value: number }[]; color?: string; name?: string }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#eef2f8" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64708a" }} interval={0} />
          <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64708a" }} tickFormatter={inrShort} />
          <Tooltip formatter={(v) => `₹${Number(v).toLocaleString("en-IN")}`} cursor={{ fill: "#f1f5fb" }} contentStyle={TOOLTIP} />
          <Bar dataKey="value" name={name} fill={color} radius={[8, 8, 2, 2]} maxBarSize={36} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
