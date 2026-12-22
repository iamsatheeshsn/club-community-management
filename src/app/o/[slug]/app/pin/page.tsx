import Link from "next/link";
import { KeyRound } from "lucide-react";
import { MemberPasswordForm } from "@/components/auth-ui";
import { IconTile } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { changeMemberPassword } from "@/server/auth";

export const metadata = { title: "Password" };

export default async function PinPage({ params }: PageProps<"/o/[slug]/app/pin">) {
  const { slug } = await params;
  const { member } = await requireMember(slug);
  return (
    <div className="min-h-dvh bg-slate-100">
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center bg-white px-6 shadow-xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <IconTile icon={KeyRound} tone="blue" size="lg" />
          <h1 className="mt-4 text-xl font-bold text-navy-900">{member.mustChangePin ? "Set your own password" : "Change password"}</h1>
          <p className="mt-1 text-sm text-muted">Hi {member.name.split(" ")[0]}, {member.mustChangePin ? "replace the password your club gave you with one only you know." : "enter your current password, then choose a new one."} Use at least 6 characters.</p>
        </div>
        <MemberPasswordForm action={changeMemberPassword} askCurrent={!member.mustChangePin} />
        {!member.mustChangePin && (
          <Link href={`/o/${slug}/app/profile`} className="mt-4 block text-center text-sm font-semibold text-brand-700">
            Cancel
          </Link>
        )}
      </div>
    </div>
  );
}
