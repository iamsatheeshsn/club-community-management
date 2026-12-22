"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { ImageDrop } from "@/components/client-bits";
import { QuickAddButton } from "@/components/master-data";
import { Card, Field, Input, LinkButton, SectionTitle, Select, Textarea } from "@/components/ui";
import { BLOOD_GROUPS, GENDERS, MARITAL, QUALIFICATIONS } from "@/lib/constants";
import type { ActionResult } from "@/lib/action";

export type MemberValues = { [key: string]: string | null | undefined; photo?: string | null };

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
}: {
  action: (p: ActionResult, fd: FormData) => Promise<ActionResult>;
  values?: MemberValues;
  /** Settings › Master Data › Member Categories */
  categories: { id: number; name: string }[];
  slug: string;
  canAddCategory: boolean;
  isNew: boolean;
  cancelHref: string;
}) {
  const [categories, setCategories] = useState(initialCategories);
  const [categoryId, setCategoryId] = useState(values.categoryId ?? "");
  const [dob, setDob] = useState(values.dob ?? "");
  const [marital, setMarital] = useState(values.maritalStatus ?? "");
  return (
    <ActionForm action={action}>
      {(state) => {
        const fe = state?.fieldErrors ?? {};
        const f = (name: string, label: string, opts: { required?: boolean; type?: string; placeholder?: string } = {}) => (
          <Field label={label} required={opts.required} error={fe[name]}>
            <Input name={name} type={opts.type ?? "text"} required={opts.required} defaultValue={values[name] ?? ""} placeholder={opts.placeholder} />
          </Field>
        );
        return (
          <Card className="p-5">
            <div className="grid grid-cols-1 gap-x-10 gap-y-8 xl:grid-cols-2">
              <div className="space-y-8">
                <section>
                  <SectionTitle>Basic Information</SectionTitle>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_160px]">
                    <div className="space-y-4">
                      {f("membershipCode", "Membership ID", { required: true, placeholder: "e.g. GVS043" })}
                      {f("name", "Name", { required: true, placeholder: "Enter full name" })}
                      {f("nickname", "Nickname", { placeholder: "Internal use only" })}
                    </div>
                    <Field label="Photograph">
                      <ImageDrop name="photo" current={values.photo ?? null} label="Upload Photo" round />
                    </Field>
                  </div>
                </section>
                <section>
                  <SectionTitle>Personal Information</SectionTitle>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <Field label="Date of Birth" required error={fe.dob}>
                      <Input name="dob" type="date" required value={dob} onChange={(e) => setDob(e.target.value)} />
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
                  </div>
                </section>
                <section>
                  <SectionTitle>Contact Information</SectionTitle>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    {f("mobile", "Mobile Number", { required: true, type: "tel", placeholder: "10-digit mobile" })}
                    {f("whatsapp", "WhatsApp Number", { type: "tel" })}
                    {f("email", "Email ID", { type: "email" })}
                  </div>
                </section>
                <section>
                  <SectionTitle>Address</SectionTitle>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="Full Address" required error={fe.address}>
                      <Textarea name="address" required defaultValue={values.address ?? ""} placeholder="Enter full address" />
                    </Field>
                    {f("locality", "Locality", { required: true, placeholder: "Locality / area" })}
                  </div>
                </section>
              </div>
              <div className="space-y-8">
                <section>
                  <SectionTitle>Emergency Contact</SectionTitle>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {f("emergencyContactName", "Emergency Contact Person", { required: true })}
                    {f("emergencyContactNumber", "Emergency Contact Number", { required: true, type: "tel" })}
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
                    <Field label="Membership Valid Till" required error={fe.validTill}>
                      <Input name="validTill" type="date" required defaultValue={values.validTill ?? ""} />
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
                    <Field label={isNew ? "Member App PIN" : "Reset App PIN"} required={isNew} error={fe.pin} hint={isNew ? "4–6 digits; member must change it at first login" : "Leave blank to keep the current PIN"} className="sm:col-span-3">
                      <Input name="pin" inputMode="numeric" pattern="\d{4,6}" required={isNew} placeholder={isNew ? "e.g. 1234" : ""} />
                    </Field>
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
