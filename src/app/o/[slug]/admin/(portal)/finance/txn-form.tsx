"use client";

import { useRef, useState } from "react";
import { CheckCircle2, Info, Paperclip, TriangleAlert } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { FilesDrop } from "@/components/client-bits";
import { MemberPicker } from "@/components/master-data";
import { Card, Field, Input, LinkButton, Notice, Select, Textarea } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import type { PayModeOption } from "@/lib/constants";
import { feeMatch, isMembershipFee, planOn, type FeeInfo, type FeePlanInfo } from "@/lib/fee-match";
import { cn, inr } from "@/lib/format";

export type TxnValues = {
  refNo?: string;
  date?: string;
  categoryId?: string;
  subCategoryId?: string;
  memberId?: string;
  party?: string;
  amount?: string;
  mode?: string;
  receivedBy?: string;
  description?: string;
};
export type TxnCategory = { id: number; name: string; subs: { id: number; name: string }[] };
export type TxnMember = { id: number; label: string; name: string; photo: string | null; fees: Record<number, FeeInfo> };

const locked = "!bg-slate-100 text-slate-600";

export function TxnForm({
  type,
  action,
  values,
  categories,
  members = [],
  plans = [],
  modes,
  linked,
  attachmentUrl,
  cancelHref,
}: {
  type: "INCOME" | "EXPENSE";
  action: (p: ActionResult, fd: FormData) => Promise<ActionResult>;
  values: TxnValues;
  categories: TxnCategory[];
  /** Income only: who the money can come from, and the yearly fees. */
  members?: TxnMember[];
  plans?: FeePlanInfo[];
  modes: PayModeOption[];
  /** Set on an entry added by a fee, contribution or event payment: category, name and amount are fixed. */
  linked?: string;
  attachmentUrl?: string | null;
  cancelHref: string;
}) {
  const inc = type === "INCOME";
  const [date, setDate] = useState(values.date ?? "");
  const [categoryId, setCategoryId] = useState(values.categoryId ?? "");
  const [subId, setSubId] = useState(values.subCategoryId ?? "");
  const [ticked, setTicked] = useState(!!values.memberId);
  const [memberId, setMemberId] = useState(values.memberId ?? "");
  const [amount, setAmount] = useState(values.amount ?? "");
  const usual = values.mode ?? (inc ? "UPI" : "BANK");
  const [mode, setMode] = useState(modes.some((m) => m.code === usual) ? usual : (modes[0]?.code ?? ""));
  const amountRef = useRef<HTMLInputElement>(null);
  const [filled, setFilled] = useState(""); // the amount we put in ourselves; a typed one is never replaced

  const category = categories.find((c) => String(c.id) === categoryId);
  const feeIncome = inc && isMembershipFee(category?.name);
  const fromMember = inc && (feeIncome || ticked);

  /** Puts the member's fee in the amount, until someone types another amount. */
  const suggest = (next: { categoryId?: string; memberId?: string; date?: string }) => {
    if (!inc || (amount !== "" && amount !== filled)) return;
    const cat = categories.find((c) => String(c.id) === (next.categoryId ?? categoryId));
    const m = members.find((x) => String(x.id) === (next.memberId ?? memberId));
    const plan = planOn(plans, next.date ?? date);
    const fee = plan && m?.fees[plan.id];
    const due = m && plan && isMembershipFee(cat?.name) && (!fee || fee.status === "UNPAID") ? String(fee?.amount ?? plan.amount) : "";
    setAmount(due);
    setFilled(due);
    if (due) amountRef.current?.dispatchEvent(new Event("change")); // clears an "Amount is required" message
  };

  return (
    <ActionForm action={action} keepOnError>
      {(state) => {
        const fe = state?.fieldErrors ?? {};
        return (
          <Card className="space-y-4 p-5">
            {linked && <Notice tone="blue">{linked}</Notice>}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Field label={inc ? "Receipt Number" : "Voucher Number"} required error={fe.refNo}>
                <Input name="refNo" required maxLength={40} defaultValue={values.refNo} />
              </Field>
              <Field label="Date" required error={fe.date}>
                <Input
                  name="date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    suggest({ date: e.target.value });
                  }}
                />
              </Field>
              <Field label={inc ? "Income Category" : "Expense Category"} required={!linked} error={fe.categoryId}>
                {linked ? (
                  <Input readOnly value={category?.name ?? ""} className={locked} />
                ) : (
                  <Select
                    name="categoryId"
                    required
                    value={categoryId}
                    onChange={(e) => {
                      setCategoryId(e.target.value);
                      setSubId("");
                      suggest({ categoryId: e.target.value });
                    }}
                  >
                    <option value="">Select category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label={inc ? "Income Sub Category" : "Expense Sub Category"} optional error={fe.subCategoryId}>
                <Select name="subCategoryId" value={subId} onChange={(e) => setSubId(e.target.value)} disabled={!category?.subs.length}>
                  <option value="">{!category ? "Select a category first" : category.subs.length ? "Select sub category" : "None for this category"}</option>
                  {category?.subs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Amount (₹)" required={!linked} error={fe.amount}>
                {linked ? (
                  <Input readOnly value={amount} className={locked} />
                ) : (
                  <Input ref={amountRef} name="amount" type="number" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
                )}
              </Field>
              <Field label="Payment Mode" required error={fe.mode} hint={`Goes to ${modes.find((m) => m.code === mode)?.account === "CASH" ? "Money in Hand" : "Bank"}.`}>
                <Select name="mode" required value={mode} onChange={(e) => setMode(e.target.value)}>
                  {modes.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            {linked ? (
              <Field label={inc ? "Received From" : "Paid To"} className="sm:max-w-md">
                <Input readOnly value={values.party ?? ""} className={locked} />
              </Field>
            ) : inc ? (
              <div className="space-y-3 rounded-2xl border border-line bg-slate-50/60 p-4">
                <label className={cn("inline-flex items-center gap-2 text-sm font-semibold", feeIncome && "cursor-default")}>
                  <input
                    type="checkbox"
                    name="isMember"
                    checked={fromMember}
                    disabled={feeIncome}
                    onChange={(e) => setTicked(e.target.checked)}
                    className="h-4 w-4 accent-brand-600"
                  />
                  Received from a member
                  {feeIncome && <span className="text-xs font-normal text-muted">(always, for membership fees)</span>}
                </label>
                <div className="grid grid-cols-1 items-end gap-3 lg:grid-cols-2">
                  {fromMember ? (
                    <div className="space-y-1">
                      <span className="block text-xs font-semibold text-ink">
                        Member<span className="ml-0.5 text-rose-500">*</span>
                      </span>
                      <MemberPicker
                        name="memberId"
                        label="Member"
                        required
                        photos
                        members={members}
                        value={memberId}
                        placeholder="Search by Membership ID or name…"
                        onChange={(v) => {
                          setMemberId(v);
                          suggest({ memberId: v });
                        }}
                      />
                    </div>
                  ) : (
                    <Field label="Received From" required error={fe.party}>
                      <Input name="party" required maxLength={160} defaultValue={values.memberId ? "" : values.party} placeholder="Enter the name" />
                    </Field>
                  )}
                </div>
                {feeIncome && memberId && <FeeHint members={members} plans={plans} memberId={memberId} date={date} amount={amount} unchanged={values.memberId === memberId && values.categoryId === categoryId} />}
              </div>
            ) : (
              <Field label="Paid To" required error={fe.party} className="sm:max-w-md">
                <Input name="party" required maxLength={160} defaultValue={values.party} placeholder="Vendor / person name" />
              </Field>
            )}

            {inc && (
              <Field label="Paid to another person, not directly to the club" optional error={fe.receivedBy} hint="Name of the person whose account (or hand) the money went to." className="sm:max-w-md">
                <Input name="receivedBy" maxLength={160} defaultValue={values.receivedBy} placeholder="Enter the person’s name" />
              </Field>
            )}

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Field label={inc ? "Description" : "Description / Purpose"} required={!inc} error={fe.description}>
                <Textarea name="description" required={!inc} defaultValue={values.description} placeholder="Enter details" />
              </Field>
              <Field label={inc ? "Attachment (Optional)" : "Bill / Invoice (Optional)"}>
                <FilesDrop name="attachment" accept=".pdf,.jpg,.jpeg,.png,.webp" hint="PDF, JPG, PNG · Max 5 MB" optimize="finance" />
                {attachmentUrl && (
                  <a href={attachmentUrl} target="_blank" className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline">
                    <Paperclip className="h-4 w-4" /> View current attachment
                  </a>
                )}
              </Field>
            </div>
            <div className="flex justify-end gap-3 border-t border-line pt-4">
              <LinkButton href={cancelHref} variant="outline">
                Cancel
              </LinkButton>
              <SubmitButton>{inc ? "Save Income" : "Save Expense"}</SubmitButton>
            </div>
          </Card>
        );
      }}
    </ActionForm>
  );
}

/** Says before saving what this income does to the member's fee. */
function FeeHint({ members, plans, memberId, date, amount, unchanged }: { members: TxnMember[]; plans: FeePlanInfo[]; memberId: string; date: string; amount: string; unchanged: boolean }) {
  const m = members.find((x) => String(x.id) === memberId);
  if (!m) return null;
  const plan = planOn(plans, date);
  const match = feeMatch(plan, plan && m.fees[plan.id], Number(amount) || 0);
  if (match.kind === "paid" && unchanged) return null;
  const [tone, Icon, text] =
    match.kind === "none"
      ? (["muted", Info, "No membership fee is set for this date, so only the income is recorded."] as const)
      : match.kind === "settles"
        ? (["green", CheckCircle2, `Saving marks ${m.name} as Paid for ${plan!.name}.`] as const)
        : match.kind === "paid"
          ? (["red", TriangleAlert, `${m.name} has already paid ${plan!.name}. For any other payment, choose a different category.`] as const)
          : match.kind === "off"
            ? (["muted", Info, `This member’s fee for ${plan!.name} is deactivated, so only the income is recorded.`] as const)
            : (["amber", TriangleAlert, `The fee for ${plan!.name} is ${inr(match.due)}. With another amount the income is recorded, but ${m.name} stays Not Paid.`] as const);
  return (
    <p role="status" className={cn("flex items-start gap-1.5 text-[13px]", { muted: "text-muted", green: "font-medium text-emerald-700", red: "font-medium text-rose-600", amber: "font-medium text-amber-700" }[tone])}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" /> {text}
    </p>
  );
}
