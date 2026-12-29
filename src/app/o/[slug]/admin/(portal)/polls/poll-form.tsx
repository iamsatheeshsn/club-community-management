"use client";

import { useRef, useState } from "react";
import { Eye, EyeOff, FileText, GripVertical, ListChecks, Lock, Plus, Send, Trophy, UserRoundX, X } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { Card, Field, Input, LinkButton, Select, Textarea } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { cn } from "@/lib/format";
import { OPTION_TONES } from "@/lib/polls";

export type PollValues = {
  question?: string;
  description?: string;
  options?: string[];
  multiple?: boolean;
  maxChoices?: number | null;
  anonymous?: boolean;
  results?: string;
  startDate?: string;
  endDate?: string;
  audience?: string;
  published?: boolean;
};

const RESULT_CHOICES = [
  { value: "AFTER_VOTE", label: "After voting", hint: "Members see results once they vote", icon: Eye },
  { value: "ALWAYS", label: "Always", hint: "Anyone can see results any time", icon: Trophy },
  { value: "AFTER_CLOSE", label: "After closing", hint: "Hidden until the poll closes", icon: EyeOff },
];

const LETTERS = "ABCDEFGHIJ";

export function PollForm({
  action,
  values,
  audiences,
  cancelHref,
  locked,
}: {
  action: (p: ActionResult, fd: FormData) => Promise<ActionResult>;
  values: PollValues;
  audiences: { value: string; label: string }[];
  cancelHref: string;
  /** People have voted: options and the choice type can no longer change. */
  locked?: boolean;
}) {
  const [options, setOptions] = useState<{ key: number; text: string }[]>(() => (values.options?.length ? values.options : ["", ""]).map((text, key) => ({ key, text })));
  const [multiple, setMultiple] = useState(!!values.multiple);
  const [results, setResults] = useState(values.results ?? "AFTER_VOTE");
  const [anonymous, setAnonymous] = useState(!!values.anonymous);
  const filled = options.filter((o) => o.text.trim()).length;
  const focusKey = useRef<number | null>(null);
  const add = () =>
    setOptions((o) => {
      if (o.length >= 10) return o;
      const key = Math.max(...o.map((x) => x.key)) + 1;
      focusKey.current = key; // the new option's input takes the cursor once it renders
      return [...o, { key, text: "" }];
    });

  return (
    <ActionForm action={action}>
      {(state) => {
        const fe = state?.fieldErrors ?? {};
        return (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            <Card className="space-y-5 p-5">
              <Field label="Question" required error={fe.question}>
                <Input name="question" required maxLength={250} defaultValue={values.question} placeholder="e.g. Where should we hold the annual day celebration?" className="h-11 text-base font-semibold" />
              </Field>
              <Field label="Description (Optional)" hint="Add context, background or links members should read before voting">
                <Textarea name="description" maxLength={2000} defaultValue={values.description} placeholder="Tell members what this poll is about…" />
              </Field>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink">
                    Options <span className="text-rose-500">*</span>
                    <span className="ml-2 font-normal text-muted">{locked ? "Locked: members have already voted" : `${filled} of 10 · at least 2`}</span>
                  </span>
                  {!locked && options.length < 10 && (
                    <button type="button" onClick={add} className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700 transition hover:bg-brand-100">
                      <Plus className="h-3.5 w-3.5" /> Add option
                    </button>
                  )}
                </div>
                <ul className="space-y-2">
                  {options.map((o, i) => (
                    <li key={o.key} className="group flex items-center gap-2 rounded-2xl border border-line/80 bg-slate-50/50 p-1.5 pl-2 transition focus-within:border-brand-300 focus-within:bg-white focus-within:shadow-sm">
                      <GripVertical className="h-4 w-4 shrink-0 text-slate-300" />
                      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-linear-to-br text-xs font-extrabold text-white shadow-sm", OPTION_TONES[i % OPTION_TONES.length])}>{LETTERS[i]}</span>
                      {locked ? (
                        <>
                          <span className="flex-1 px-1 text-sm font-medium text-ink">{o.text}</span>
                          <Lock className="mr-2 h-3.5 w-3.5 text-slate-400" />
                        </>
                      ) : (
                        <>
                          <input
                            ref={(el) => {
                              if (el && focusKey.current === o.key) {
                                focusKey.current = null;
                                el.focus();
                              }
                            }}
                            name="option"
                            value={o.text}
                            maxLength={200}
                            onChange={(e) => setOptions((all) => all.map((x) => (x.key === o.key ? { ...x, text: e.target.value } : x)))}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                if (i === options.length - 1) add();
                              }
                            }}
                            placeholder={`Option ${i + 1}`}
                            aria-label={`Option ${i + 1}`}
                            className="h-8 min-w-0 flex-1 bg-transparent px-1 text-sm text-ink outline-none placeholder:text-slate-400"
                          />
                          <button
                            type="button"
                            disabled={options.length <= 2}
                            onClick={() => setOptions((all) => all.filter((x) => x.key !== o.key))}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400"
                            aria-label={`Remove option ${i + 1}`}
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
                {fe.option && <span className="field-error">{fe.option}</span>}
              </div>

              <div className={cn("rounded-2xl border p-4 transition", multiple ? "border-brand-200 bg-brand-50/40" : "border-line/80")}>
                <label className={cn("flex items-start gap-3", locked ? "cursor-not-allowed opacity-70" : "cursor-pointer")}>
                  <input type="checkbox" name="multiple" checked={multiple} disabled={locked} onChange={(e) => setMultiple(e.target.checked)} className="peer sr-only" />
                  <span className={cn("relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition", multiple ? "bg-brand-600" : "bg-slate-300")}>
                    <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", multiple ? "left-[18px]" : "left-0.5")} />
                  </span>
                  <span>
                    <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
                      <ListChecks className="h-4 w-4 text-brand-600" /> Allow multiple choices
                    </span>
                    <span className="text-xs text-muted">Members can tick more than one option.</span>
                  </span>
                </label>
                {multiple && !locked && (
                  <div className="mt-3 max-w-xs pl-12">
                    <Field label="Maximum choices" hint="Leave empty to allow any number" error={fe.maxChoices}>
                      <Input name="maxChoices" type="number" min={2} max={Math.max(2, filled)} defaultValue={values.maxChoices ?? ""} placeholder="Any number" />
                    </Field>
                  </div>
                )}
                {locked && multiple && <input type="hidden" name="multiple" value="on" />}
              </div>
            </Card>

            <div className="space-y-4">
              <Card className="space-y-4 p-5">
                <p className="text-sm font-extrabold text-navy-900">Schedule &amp; audience</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Opens on" required error={fe.startDate}>
                    <Input name="startDate" type="date" required defaultValue={values.startDate} />
                  </Field>
                  <Field label="Closes on" required error={fe.endDate}>
                    <Input name="endDate" type="date" required defaultValue={values.endDate} />
                  </Field>
                </div>
                <Field label="Who can vote" required error={fe.audience}>
                  <Select name="audience" defaultValue={values.audience ?? "ALL"}>
                    {audiences.map((a) => (
                      <option key={a.value} value={a.value}>
                        {a.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </Card>

              <Card className="space-y-3 p-5">
                <p className="text-sm font-extrabold text-navy-900">Results &amp; privacy</p>
                <input type="hidden" name="results" value={results} />
                <div className="grid gap-2">
                  {RESULT_CHOICES.map((r) => (
                    <button
                      key={r.value}
                      type="button"
                      onClick={() => setResults(r.value)}
                      className={cn("flex items-center gap-3 rounded-xl border p-2.5 text-left transition", results === r.value ? "border-brand-400 bg-brand-50 ring-2 ring-brand-100" : "border-line/80 hover:border-slate-300")}
                    >
                      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", results === r.value ? "bg-linear-to-br from-brand-500 to-violet-500 text-white shadow" : "bg-slate-100 text-slate-500")}>
                        <r.icon className="h-4 w-4" />
                      </span>
                      <span>
                        <span className="block text-sm font-bold text-ink">{r.label}</span>
                        <span className="block text-[11px] text-muted">{r.hint}</span>
                      </span>
                    </button>
                  ))}
                </div>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line/80 p-2.5 transition hover:border-slate-300">
                  <input type="checkbox" name="anonymous" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} className="mt-1 h-4 w-4 accent-brand-600" />
                  <span>
                    <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
                      <UserRoundX className="h-4 w-4 text-violet-600" /> Anonymous voting
                    </span>
                    <span className="block text-[11px] text-muted">Admins see only the totals, not who voted for what.</span>
                  </span>
                </label>
              </Card>

              <div className="flex flex-wrap justify-end gap-2">
                <LinkButton href={cancelHref} variant="outline">
                  Cancel
                </LinkButton>
                {!values.published && (
                  <SubmitButton variant="outline" name="intent" value="draft">
                    <FileText className="h-4 w-4" /> Save Draft
                  </SubmitButton>
                )}
                <SubmitButton name="intent" value="publish">
                  <Send className="h-4 w-4" /> {values.published ? "Save Changes" : "Publish Poll"}
                </SubmitButton>
              </div>
            </div>
          </div>
        );
      }}
    </ActionForm>
  );
}
