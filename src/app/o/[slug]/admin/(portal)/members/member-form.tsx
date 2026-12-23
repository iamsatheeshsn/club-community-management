"use client";

import { useState } from "react";
import Link from "next/link";
import { Save } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { ImageDrop } from "@/components/client-bits";
import { QuickAddButton } from "@/components/master-data";
import { Card, Field, Input, LinkButton, Notice, SectionTitle, Select, Textarea } from "@/components/ui";
import { BLOOD_GROUPS, GENDERS, MARITAL, QUALIFICATIONS } from "@/lib/constants";
import type { PayModeOption } from "@/lib/constants";
import type { ActionResult } from "@/lib/action";

export type MemberValues = { [key: string]: string | null | undefined; photo?: string | null };

/** The membership fee shown in the form. The amount comes from Settings and is never sent back. */
export type MemberFeeBox = {
  planId: number;
  name: string;
  amount: string;
  /** "" = nothing recorded for this member yet (Edit Member only). */
  status: "PAID" | "UNPAID" | "";
  paidOn: string;
  mode: string;
  modes: PayModeOption[];
  reference: string;
  /** What was recorded when the form opened, so a change made elsewhere meanwhile is noticed. */
  was: string;
  /** False: shown, but this admin user may not record payments. */
  canRecord: boolean;
  deactivated?: boolean;
};

function FeeSection({ fee, isNew, settingsHref, errors, today }: { fee: MemberFeeBox | null; isNew: boolean; settingsHref: string | null; errors: Record<string, string>; today: string }) {
  const [status, setStatus] = useState<string>(fee?.status ?? "");
  if (!fee)
    return (
      <section>
        <SectionTitle>Membership Fee</SectionTitle>
        <Notice tone="amber">
          The membership fee for this year is not set, so no fee is recorded.{" "}
          {settingsHref ? (
            <Link href={settingsHref} className="font-semibold underline underline-offset-2">
              Set it in Settings › Membership Fee
            </Link>
          ) : (
            "An administrator can set it in Settings › Membership Fee."
          )}
        </Notice>
      </section>
    );
  const locked = !fee.canRecord || !!fee.deactivated;
  const paid = status === "PAID";
  return (
    <section>
      <SectionTitle>Membership Fee</SectionTitle>
      {!locked && (
        <>
          <input type="hidden" name="feePlanId" value={fee.planId} />
          <input type="hidden" name="feeWas" value={fee.was} />
        </>
      )}
      {isNew && !fee.canRecord && (
        <>
          <input type="hidden" name="feePlanId" value={fee.planId} />
          <input type="hidden" name="feeStatus" value="UNPAID" />
        </>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Amount (₹)" hint={`${fee.name} · set in Settings`}>
          <Input value={fee.amount} readOnly tabIndex={-1} className="cursor-not-allowed !bg-slate-100 font-semibold" />
        </Field>
        <Field
          label="Fee Status"
          required={!locked && fee.status !== ""}
          error={errors.feeStatus}
          hint={fee.deactivated ? "This fee is deactivated. Reactivate it from the member's page." : !fee.canRecord ? "You do not have permission to record fee payments." : undefined}
        >
          <Select name={locked ? undefined : "feeStatus"} value={status} onChange={(e) => setStatus(e.target.value)} disabled={locked}>
            {fee.status === "" && <option value="">Not recorded</option>}
            <option value="UNPAID">Unpaid</option>
            <option value="PAID">Paid</option>
          </Select>
        </Field>
        {paid && (
          <>
            <Field label="Payment Date" required={!locked} error={errors.feePaidOn}>
              <Input type="date" name={locked ? undefined : "feePaidOn"} defaultValue={fee.paidOn || today} required disabled={locked} />
            </Field>
            <Field label="Payment Mode" required={!locked} error={errors.feeMode}>
              <Select name={locked ? undefined : "feeMode"} defaultValue={fee.mode} required disabled={locked}>
                <option value="">Select mode</option>
                {fee.modes.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Reference / Transaction No." optional className="sm:col-span-2" error={errors.feeReference}>
              <Input name={locked ? undefined : "feeReference"} defaultValue={fee.reference} maxLength={100} placeholder="UPI ref, cheque no…" disabled={locked} />
            </Field>
          </>
        )}
      </div>
      {!locked && paid && fee.status !== "PAID" && <p className="mt-2 text-xs text-muted">An income entry is added to Finance automatically.</p>}
      {!locked && !paid && fee.status === "PAID" && <p className="mt-2 text-xs font-medium text-amber-700">Saving removes this payment and its income entry from Finance.</p>}
    </section>
  );
}

function age(dob: string) {
  if (!dob) return "";
  const d = new Date(dob);
  const n = new Date();
  let a = n.getFullYear() - d.getFullYear();
  if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--;
  return a >= 0 && a < 130 ? String(a) : "";
}

export function MemberForm({
  action,
  values = {},
  categories: initialCategories,
  slug,
  canAddCategory,
  isNew,
  cancelHref,
  fee,
  feeSettingsHref,
  today,
}: {
  action: (p: ActionResult, fd: FormData) => Promise<ActionResult>;
  values?: MemberValues;
  /** Settings › Master Data › Member Categories */
  categories: { id: number; name: string }[];
  slug: string;
  canAddCategory: boolean;
  isNew: boolean;
  cancelHref: string;
  /** null = no fee is set for this year */
  fee: MemberFeeBox | null;
  feeSettingsHref: string | null;
  today: string;
}) {
  const [categories, setCategories] = useState(initialCategories);
  const [categoryId, setCategoryId] = useState(values.categoryId ?? "");
  const [dob, setDob] = useState(values.dob ?? "");
  const [marital, setMarital] = useState(values.maritalStatus ?? "");
  return (
    <ActionForm action={action} keepOnError>
      {(state) => {
        const fe = state?.fieldErrors ?? {};
        const f = (name: string, label: string, opts: { required?: boolean; optional?: boolean; type?: string; placeholder?: string } = {}) => (
          <Field label={label} required={opts.required} optional={opts.optional} error={fe[name]}>
            <Input name={name} type={opts.type ?? "text"} required={opts.required} defaultValue={values[name] ?? ""} placeholder={opts.placeholder} />
          </Field>
        );
        const mobile = f("mobile", "Mobile Number", { required: true, type: "tel", placeholder: "10-digit mobile" });
        const password = (
          <Field label={isNew ? "Member App Password" : "Reset App Password"} error={fe.password} hint={isNew ? "They sign in with their mobile number and this password, and must set their own at first login" : "Leave blank to keep the current password"}>
            <Input name="password" autoComplete="off" minLength={6} maxLength={64} defaultValue={values.password ?? ""} placeholder="At least 6 characters" />
          </Field>
        );
        return (
          <Card className="p-5">
            {!isNew && <input type="hidden" name="version" value={values.version ?? ""} />}
            {isNew && (
              <div className="mb-6">
                <Notice>
                  Only the <b>Membership ID, Name and Mobile Number</b> are required{fee ? <>, plus whether the <b>Membership Fee</b> is paid</> : null}. The member can complete the rest from <b>My Profile</b> in the app.
                </Notice>
              </div>
            )}
            <div className="grid grid-cols-1 gap-x-10 gap-y-8 xl:grid-cols-2">
              <div className="space-y-8">
                <section>
                  <SectionTitle>Basic Information</SectionTitle>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_160px]">
                    <div className="space-y-4">
                      {f("membershipCode", "Membership ID", { required: true, placeholder: "e.g. GVS043" })}
                      {f("name", "Name", { required: true, placeholder: "Enter full name" })}
                      {isNew ? (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          {mobile}
                          {password}
                        </div>
                      ) : (
                        f("nickname", "Nickname")
                      )}
                    </div>
                    <Field label="Photograph">
                      <ImageDrop name="photo" current={values.photo ?? null} label="Upload Photo" round />
                    </Field>
                  </div>
                </section>
                <FeeSection fee={fee} isNew={isNew} settingsHref={feeSettingsHref} errors={fe} today={today} />
                <section>
                  <SectionTitle>Personal Information</SectionTitle>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <Field label="Date of Birth" error={fe.dob}>
                      <Input name="dob" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
                    </Field>
                    <Field label="Age">
                      <Input value={age(dob)} disabled placeholder="Auto" />
                    </Field>
                    <Field label="Blood Group">
                      <Select name="bloodGroup" defaultValue={values.bloodGroup ?? ""}>
                        <option value="">Select</option>
                        {BLOOD_GROUPS.map((b) => (
                          <option key={b}>{b}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Gender">
                      <Select name="gender" defaultValue={values.gender ?? ""}>
                        <option value="">Select</option>
                        {GENDERS.map((b) => (
                          <option key={b}>{b}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Marital Status">
                      <Select name="maritalStatus" value={marital} onChange={(e) => setMarital(e.target.value)}>
                        <option value="">Select</option>
                        {MARITAL.map((b) => (
                          <option key={b}>{b}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Children" error={fe.children}>
                      <Input name="children" type="number" min="0" defaultValue={values.children ?? ""} />
                    </Field>
                    {marital === "Married" && <div className="sm:col-span-3">{f("spouseName", "Spouse Name")}</div>}
                    {isNew && <div className="sm:col-span-3">{f("nickname", "Nickname")}</div>}
                  </div>
                </section>
                <section>
                  <SectionTitle>Contact Information</SectionTitle>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    {!isNew && mobile}
                    {f("whatsapp", "WhatsApp Number", { type: "tel" })}
                    {f("email", "Email ID", { type: "email" })}
                  </div>
                </section>
                <section>
                  <SectionTitle>Address</SectionTitle>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="Full Address" optional error={fe.address}>
                      <Textarea name="address" defaultValue={values.address ?? ""} placeholder="Enter full address" />
                    </Field>
                    {f("locality", "Locality", { optional: true, placeholder: "Locality / area" })}
                  </div>
                </section>
              </div>
              <div className="space-y-8">
                <section>
                  <SectionTitle>Emergency Contact</SectionTitle>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {f("emergencyContactName", "Emergency Contact Person", { optional: true })}
                    {f("emergencyContactNumber", "Emergency Contact Number", { optional: true, type: "tel" })}
                  </div>
                </section>
                <section>
                  <SectionTitle>Professional Information</SectionTitle>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {f("occupation", "Occupation")}
                    {f("company", "Company")}
                  </div>
                </section>
                <section>
                  <SectionTitle>Education and Skills</SectionTitle>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="Educational Qualification">
                      <Select name="qualification" defaultValue={values.qualification ?? ""}>
                        <option value="">Select qualification</option>
                        {QUALIFICATIONS.map((b) => (
                          <option key={b}>{b}</option>
                        ))}
                      </Select>
                    </Field>
                    {f("skills", "Proficiency / Skills", { placeholder: "e.g. Management, Coaching, IT" })}
                  </div>
                </section>
                <section>
                  <SectionTitle>Medical Information</SectionTitle>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <Field label="Medical Condition">
                      <Textarea name="medicalCondition" defaultValue={values.medicalCondition ?? ""} placeholder="If any" />
                    </Field>
                    <Field label="Allergy">
                      <Textarea name="allergy" defaultValue={values.allergy ?? ""} placeholder="If any" />
                    </Field>
                    <Field label="Current Medication">
                      <Textarea name="medication" defaultValue={values.medication ?? ""} placeholder="If any" />
                    </Field>
                  </div>
                </section>
                <section>
                  <SectionTitle>Membership Details</SectionTitle>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <Field label="Membership Status">
                      <Select name="status" defaultValue={values.status ?? "ACTIVE"}>
                        <option value="ACTIVE">Active</option>
                        <option value="PENDING">Pending</option>
                        <option value="EXPIRED">Expired</option>
                        <option value="INACTIVE">Inactive</option>
                      </Select>
                    </Field>
                    <Field label="Membership Valid Till" error={fe.validTill}>
                      <Input name="validTill" type="date" defaultValue={values.validTill ?? ""} />
                    </Field>
                    <Field label="Category">
                      <div className="flex gap-2">
                        <Select name="categoryId" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="min-w-0 flex-1">
                          <option value="">— Select category —</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </Select>
                        {canAddCategory && (
                          <QuickAddButton
                            slug={slug}
                            kind="MEMBER"
                            title="Add Member Category"
                            label="Category Name"
                            onAdded={(c) => {
                              setCategories((x) => [...x, c].sort((a, b) => a.name.localeCompare(b.name)));
                              setCategoryId(String(c.id));
                            }}
                          />
                        )}
                      </div>
                    </Field>
                    {!isNew && <div className="sm:col-span-3">{password}</div>}
                  </div>
                </section>
                <section>
                  <SectionTitle>Specific Notes</SectionTitle>
                  <Textarea name="notes" defaultValue={values.notes ?? ""} placeholder="Enter any specific notes / remarks" />
                </section>
              </div>
            </div>
            <div className="mt-8 flex justify-end gap-3 border-t border-line pt-4">
              <LinkButton href={cancelHref} variant="outline">
                Cancel
              </LinkButton>
              <SubmitButton pendingText="Saving…">
                <Save className="h-4 w-4" /> Save Member
              </SubmitButton>
            </div>
          </Card>
        );
      }}
    </ActionForm>
  );
}
