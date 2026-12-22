"use client";

import { KeyRound } from "lucide-react";
import { ActionForm, SubmitButton } from "./form";
import { Field, Input } from "./ui";
import type { ActionResult } from "@/lib/action";

export function ChangePasswordForm({ action }: { action: (p: ActionResult, fd: FormData) => Promise<ActionResult> }) {
  return (
    <ActionForm action={action} className="space-y-4" resetOnSuccess>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Field label="Current Password" required>
          <Input name="current" type="password" required autoComplete="current-password" />
        </Field>
        <Field label="New Password" required hint="At least 8 characters">
          <Input name="next" type="password" required minLength={8} autoComplete="new-password" />
        </Field>
        <Field label="Confirm New Password" required>
          <Input name="confirm" type="password" required minLength={8} autoComplete="new-password" />
        </Field>
      </div>
      <SubmitButton>
        <KeyRound className="h-4 w-4" /> Change Password
      </SubmitButton>
    </ActionForm>
  );
}
