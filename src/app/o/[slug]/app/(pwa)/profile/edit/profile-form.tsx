"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { BriefcaseBusiness, HeartPulse, Lock, MapPin, Phone, Save, Siren, User, Users } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { AvatarPicker } from "@/components/client-bits";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { BLOOD_GROUPS, GENDERS, MARITAL, QUALIFICATIONS } from "@/lib/constants";
import type { ActionResult } from "@/lib/action";
import type { PERSONAL_LABELS } from "@/lib/member-fields";

type Key = keyof typeof PERSONAL_LABELS;

// 16px text: iPhones zoom the page when a smaller field is tapped
const box = "h-11 text-base!";

function Section({ icon: Icon, title, note, children }: { icon: typeof User; title: string; note?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-line/50">
      <h2 className="mb-3 flex items-center gap-2.5 text-sm font-bold text-navy-900">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
          <Icon className="h-4 w-4" />
        </span>
        {title}
      </h2>
      {note && <p className="-mt-1 mb-3 text-xs text-muted">{note}</p>}
      <div className="space-y-3.5">{children}</div>
    </section>
  );
}

export function ProfileForm({
  action,
  values,
  photo,
  version,
  today,
  readOnly,
  cancelHref,
}: {
  action: (p: ActionResult, fd: FormData) => Promise<ActionResult>;
  values: Record<Key, string>;
  photo: string | null;
  version: string;
  today: string;
  readOnly: { code: string; mobile: string; category: string | null };
  cancelHref: string;
}) {
  const [marital, setMarital] = useState(values.maritalStatus);
  return (
    <ActionForm action={action} keepOnError>
      {(state) => {
        const fe = state?.fieldErrors ?? {};
        const text = (name: Key, label: string, { optional, ...rest }: React.ComponentProps<"input"> & { optional?: boolean } = {}) => (
          <Field label={label} required={rest.required} optional={optional} error={fe[name]}>
            <Input name={name} defaultValue={values[name]} className={box} {...rest} />
          </Field>
        );
        const area = (name: Key, label: string, placeholder?: string, maxLength = 2000, optional = false) => (
          <Field label={label} optional={optional} error={fe[name]}>
            <Textarea name={name} defaultValue={values[name]} maxLength={maxLength} placeholder={placeholder} className="text-base!" />
          </Field>
        );
        const pick = (name: Key, label: string, options: readonly string[]) => (
          <Field label={label} error={fe[name]}>
            <Select name={name} defaultValue={values[name]} className={box}>
              <option value="">Select</option>
              {/* a value saved earlier that is not in the list stays selectable */}
              {values[name] && !options.includes(values[name]) && <option>{values[name]}</option>}
              {options.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </Select>
          </Field>
        );
        return (
          <div className="space-y-3">
            <input type="hidden" name="version" value={version} />
            <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-line/50">
              <AvatarPicker name="photo" current={photo} initials={values.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()} />
              {fe.photo && <p className="field-error mt-2 text-center">{fe.photo}</p>}
              <dl className="mt-4 divide-y divide-line/70 rounded-xl bg-slate-50 px-3 text-[13px] ring-1 ring-line/60">
                {(
                  [
                    ["Membership ID", readOnly.code],
                    ["Mobile (your login)", readOnly.mobile],
                    ["Category", readOnly.category],
                  ] as const
                ).map(
                  ([k, v]) =>
                    v && (
                      <div key={k} className="flex items-center justify-between gap-3 py-2.5">
                        <dt className="flex items-center gap-1.5 text-muted">
                          <Lock className="h-3 w-3" /> {k}
                        </dt>
                        <dd className="text-right font-semibold text-navy-900 [overflow-wrap:anywhere]">{v}</dd>
                      </div>
                    ),
                )}
              </dl>
              <p className="mt-2 text-[11px] text-muted">Only your club admin can change these.</p>
            </div>

            <Section icon={User} title="Personal">
              {text("name", "Full Name", { required: true, maxLength: 120, autoComplete: "name" })}
              {text("nickname", "Nickname", { maxLength: 80 })}
              {text("dob", "Date of Birth", { type: "date", min: "1900-01-01", max: today })}
              <div className="grid grid-cols-2 gap-3">
                {pick("gender", "Gender", GENDERS)}
                {pick("bloodGroup", "Blood Group", BLOOD_GROUPS)}
              </div>
            </Section>

            <Section icon={Phone} title="Contact">
              {text("email", "Email Address", { type: "email", maxLength: 160, autoComplete: "email", placeholder: "name@example.com" })}
              {text("whatsapp", "WhatsApp Number", { type: "tel", maxLength: 16, pattern: "\\+?[0-9 ]{10,15}", title: "WhatsApp number must be 10–15 digits", placeholder: "10-digit number" })}
            </Section>

            <Section icon={MapPin} title="Address">
              {area("address", "Full Address", "House, street, city, PIN code", 1000, true)}
              {text("locality", "Locality", { optional: true, maxLength: 120, placeholder: "Area or neighbourhood" })}
            </Section>

            <Section icon={Users} title="Family">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Marital Status" error={fe.maritalStatus}>
                  <Select name="maritalStatus" value={marital} onChange={(e) => setMarital(e.target.value)} className={box}>
                    <option value="">Select</option>
                    {marital && !MARITAL.includes(marital) && <option>{marital}</option>}
                    {MARITAL.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </Select>
                </Field>
                {text("children", "Children", { type: "number", inputMode: "numeric", min: 0, max: 30 })}
              </div>
              {marital === "Married" && text("spouseName", "Spouse Name", { maxLength: 120 })}
            </Section>

            <Section icon={Siren} title="Emergency Contact" note="Who should the club call if you need help?">
              {text("emergencyContactName", "Contact Person", { optional: true, maxLength: 120 })}
              {text("emergencyContactNumber", "Contact Number", { optional: true, type: "tel", maxLength: 16, pattern: "\\+?[0-9 ]{6,15}", title: "Enter a valid phone number" })}
            </Section>

            <Section icon={BriefcaseBusiness} title="Work and Education">
              {text("occupation", "Occupation", { maxLength: 120 })}
              {text("company", "Company", { maxLength: 160 })}
              {pick("qualification", "Educational Qualification", QUALIFICATIONS)}
              {text("skills", "Skills", { maxLength: 255, placeholder: "e.g. Coaching, Accounts, IT" })}
            </Section>

            <Section icon={HeartPulse} title="Medical" note="Useful in an emergency. Leave blank if none.">
              {area("medicalCondition", "Medical Condition")}
              {area("allergy", "Allergy")}
              {area("medication", "Current Medication")}
            </Section>

            <div className="flex gap-3 pt-1">
              <Link href={cancelHref} className="flex h-12 flex-1 items-center justify-center rounded-xl bg-white text-sm font-bold text-ink shadow-card ring-1 ring-line">
                Cancel
              </Link>
              <SubmitButton size="lg" className="h-12 flex-[2] rounded-xl" pendingText="Saving…">
                <Save className="h-4 w-4" /> Save Changes
              </SubmitButton>
            </div>
          </div>
        );
      }}
    </ActionForm>
  );
}
